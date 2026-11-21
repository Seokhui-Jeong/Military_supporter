package kr.co.plani.sysncinsight.api.tools.yebigunhelper;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import kr.co.plani.sysncinsight.api.tools.yebigunhelper.controller.YebigunHelperController;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

/** 가짜 Core(JDK 내장 HTTP 서버)를 띄워 중계·CommonResponse 감싸기를 확인한다. 실제 FastAPI·DB는 필요 없다. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class YebigunHelperRelayTest {

    static final ObjectMapper JSON = new ObjectMapper();
    static final AtomicReference<String> lastSeen = new AtomicReference<>();   // "METHOD path?query body"
    static final HttpServer fakeCore = startFakeCore();

    static HttpServer startFakeCore() {
        try {
            HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            s.createContext("/", ex -> {
                URI u = ex.getRequestURI();
                String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                lastSeen.set(ex.getRequestMethod() + " " + u.getRawPath()
                        + (u.getRawQuery() == null ? "" : "?" + u.getRawQuery()) + " " + body);
                int status = 200;
                String out;
                switch (u.getPath()) {
                    case "/api/schedule" -> out = "{\"found\":true,\"department\":{\"name\":\"컴퓨터융합학부\"}}";
                    case "/api/chat" -> out = "{\"reply\":\"안녕하세요\",\"echo\":" + body + "}";
                    case "/api/forms/DEFER_APPLICATION/validate" -> {
                        status = 422;
                        out = "{\"detail\":[{\"msg\":\"field required\"}]}";
                    }
                    default -> {
                        status = 404;
                        out = "{\"detail\":\"Not Found\"}";
                    }
                }
                byte[] bytes = out.getBytes(StandardCharsets.UTF_8);
                ex.getResponseHeaders().add("Content-Type", "application/json");
                ex.sendResponseHeaders(status, bytes.length);
                ex.getResponseBody().write(bytes);
                ex.close();
            });
            s.start();
            return s;
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    @DynamicPropertySource
    static void coreUrl(DynamicPropertyRegistry r) {
        r.add("tool.yebigun-helper.core-base-url", () -> "http://127.0.0.1:" + fakeCore.getAddress().getPort());
        r.add("tool.yebigun-helper.core-path", () -> "/api");
    }

    @AfterAll
    static void stop() {
        fakeCore.stop(0);
    }

    @Autowired
    TestRestTemplate http;

    @Test
    void getIsRelayedWithEncodedQueryAndWrapped() throws Exception {
        String q = "department=%EC%BB%B4%ED%93%A8%ED%84%B0%EC%9C%B5%ED%95%A9%ED%95%99%EB%B6%80&year=2026";
        ResponseEntity<String> res = http.getForEntity(URI.create(base() + "/schedule?" + q), String.class);
        JsonNode j = JSON.readTree(res.getBody());

        assertThat(res.getStatusCode().value()).isEqualTo(200);
        assertThat(j.get("success").asBoolean()).isTrue();
        assertThat(j.get("code").asText()).isEqualTo("200");
        assertThat(j.at("/data/department/name").asText()).isEqualTo("컴퓨터융합학부");
        assertThat(lastSeen.get()).startsWith("GET /api/schedule?" + q);   // 경로·쿼리를 바꾸지 않음
    }

    @Test
    void postBodyIsRelayed() throws Exception {
        HttpHeaders h = new HttpHeaders();
        h.setContentType(MediaType.APPLICATION_JSON);
        String body = "{\"mode\":\"GUIDE\",\"message\":\"훈련 언제예요?\"}";
        ResponseEntity<String> res = http.postForEntity(base() + "/chat", new HttpEntity<>(body, h), String.class);
        JsonNode j = JSON.readTree(res.getBody());

        assertThat(j.get("success").asBoolean()).isTrue();
        assertThat(j.at("/data/reply").asText()).isEqualTo("안녕하세요");
        assertThat(j.at("/data/echo/message").asText()).isEqualTo("훈련 언제예요?");
        assertThat(lastSeen.get()).startsWith("POST /api/chat ");
    }

    @Test
    void coreErrorKeepsStatusAndBody() throws Exception {
        HttpHeaders h = new HttpHeaders();
        h.setContentType(MediaType.APPLICATION_JSON);
        ResponseEntity<String> res = http.postForEntity(base() + "/forms/DEFER_APPLICATION/validate",
                new HttpEntity<>("{\"values\":{}}", h), String.class);
        JsonNode j = JSON.readTree(res.getBody());

        assertThat(res.getStatusCode().value()).isEqualTo(422);
        assertThat(j.get("success").asBoolean()).isFalse();
        assertThat(j.get("code").asText()).isEqualTo("422");
        assertThat(j.get("message").asText()).isEqualTo("입력값이 올바르지 않습니다.");
        assertThat(j.at("/data/detail/0/msg").asText()).isEqualTo("field required");
    }

    @Test
    void fastApiDetailTextBecomesMessage() throws Exception {
        ResponseEntity<String> res = http.getForEntity(base() + "/nothing-here", String.class);
        JsonNode j = JSON.readTree(res.getBody());

        assertThat(res.getStatusCode().value()).isEqualTo(404);
        assertThat(j.get("message").asText()).isEqualTo("Not Found");
    }

    @Test
    void pathTraversalIsRejected() throws Exception {
        ResponseEntity<String> res = http.getForEntity(URI.create(base() + "/a/%2e%2e/secret"), String.class);
        assertThat(res.getStatusCode().value()).isEqualTo(400);   // 톰캣이 먼저 막거나, 우리가 400으로 막음
    }

    @Test
    void safePathCheck() {
        assertThat(YebigunHelperController.isSafe("/schedule")).isTrue();
        assertThat(YebigunHelperController.isSafe("/forms/DEFER_APPLICATION/fields")).isTrue();
        assertThat(YebigunHelperController.isSafe("/a/%2e%2e/secret")).isFalse();
        assertThat(YebigunHelperController.isSafe("/../other-tool")).isFalse();
        assertThat(YebigunHelperController.isSafe("/a%5Cb")).isFalse();
        assertThat(YebigunHelperController.isSafe("")).isFalse();
    }

    private String base() {
        return http.getRootUri() + "/api/tools/yebigun-helper";
    }
}
