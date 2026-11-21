package kr.co.plani.sysncinsight.api.tools.yebigunhelper;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.ResponseEntity;

import static org.assertj.core.api.Assertions.assertThat;

/** Core가 꺼져 있으면 502 + success:false + 안내 문구. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "tool.yebigun-helper.core-base-url=http://127.0.0.1:1",
        "tool.yebigun-helper.core-timeout=3s"})
class YebigunHelperCoreDownTest {

    @Autowired
    TestRestTemplate http;

    @Test
    void coreDownReturns502() throws Exception {
        ResponseEntity<String> res = http.getForEntity(http.getRootUri() + "/api/tools/yebigun-helper/training-types", String.class);
        JsonNode j = new ObjectMapper().readTree(res.getBody());

        assertThat(res.getStatusCode().value()).isEqualTo(502);
        assertThat(j.get("success").asBoolean()).isFalse();
        assertThat(j.get("code").asText()).isEqualTo("502");
        assertThat(j.get("message").asText()).isEqualTo("Core에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
        assertThat(j.get("message").asText()).doesNotContain("127.0.0.1").doesNotContain("http");   // Core 주소는 로그에만
    }
}
