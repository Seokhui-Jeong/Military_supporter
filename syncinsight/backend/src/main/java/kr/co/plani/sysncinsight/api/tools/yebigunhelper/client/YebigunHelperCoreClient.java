package kr.co.plani.sysncinsight.api.tools.yebigunhelper.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.NullNode;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

import java.net.URI;
import java.time.Duration;

/**
 * Core(FastAPI)에 요청을 그대로 넘긴다. 경로·쿼리·JSON 본문을 바꾸지 않는다.
 * 입력값에는 개인정보가 있을 수 있으므로 본문은 로그에 남기지 않는다 (경로와 상태 코드만).
 */
@Component
public class YebigunHelperCoreClient {

    private static final Logger log = LoggerFactory.getLogger(YebigunHelperCoreClient.class);

    /** Core 응답. 연결 자체가 안 되면 call()이 null을 돌려준다. */
    public record CoreResult(int status, JsonNode body) {
    }

    private final WebClient webClient;
    private final String coreBaseUrl;
    private final String corePath;
    private final Duration timeout;

    public YebigunHelperCoreClient(
            WebClient.Builder builder,
            @Value("${tool.yebigun-helper.core-base-url:http://localhost:8000}") String coreBaseUrl,
            @Value("${tool.yebigun-helper.core-path:/api}") String corePath,
            @Value("${tool.yebigun-helper.core-timeout:90s}") Duration timeout) {
        this.coreBaseUrl = stripSlash(coreBaseUrl);
        this.corePath = stripSlash(corePath);
        this.timeout = timeout;
        this.webClient = builder
                .codecs(c -> c.defaultCodecs().maxInMemorySize(4 * 1024 * 1024))   // 학과 목록 등 큰 응답
                .build();
    }

    @PostConstruct
    void logCoreTarget() {
        log.info("학생예비군 도우미 → Core 연동: {}{}", coreBaseUrl, corePath);
    }

    /**
     * @param path  "/schedule" 처럼 도구 기본 경로 뒤의 부분 (URL 인코딩된 그대로)
     * @param query "department=%EC%BB%B4..." (인코딩된 그대로) 또는 null
     * @param body  POST 본문 또는 null
     */
    public CoreResult call(HttpMethod method, String path, String query, JsonNode body) {
        URI uri = URI.create(coreBaseUrl + corePath + path + (query == null || query.isEmpty() ? "" : "?" + query));
        try {
            WebClient.RequestBodySpec spec = webClient.method(method).uri(uri).accept(MediaType.APPLICATION_JSON);
            WebClient.RequestHeadersSpec<?> req = body == null ? spec : spec.contentType(MediaType.APPLICATION_JSON).bodyValue(body);
            CoreResult result = req.exchangeToMono(res -> res.bodyToMono(JsonNode.class)
                            .onErrorResume(e -> Mono.empty())          // JSON이 아닌 응답
                            .defaultIfEmpty(NullNode.getInstance())
                            .map(b -> new CoreResult(res.statusCode().value(), b)))
                    .timeout(timeout)
                    .block();
            log.debug("Core {} {} → {}", method, path, result == null ? "-" : result.status());
            return result;
        } catch (Exception e) {
            log.warn("Core 호출 실패: {} {}{} — {}", method, coreBaseUrl, corePath + path, e.getMessage());
            return null;
        }
    }

    public String target() {
        return coreBaseUrl + corePath;
    }

    private static String stripSlash(String s) {
        return s.endsWith("/") ? s.substring(0, s.length() - 1) : s;
    }
}
