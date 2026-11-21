package kr.co.plani.sysncinsight.api.tools.yebigunhelper.controller;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
import kr.co.plani.sysncinsight.api.tools.yebigunhelper.client.YebigunHelperCoreClient;
import kr.co.plani.sysncinsight.api.tools.yebigunhelper.client.YebigunHelperCoreClient.CoreResult;
import kr.co.plani.sysncinsight.api.tools.yebigunhelper.dto.CommonResponse;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UriUtils;

import java.nio.charset.StandardCharsets;

/**
 * /api/tools/yebigun-helper/** 로 온 요청을 Core로 그대로 넘기고 응답을 CommonResponse로 감싼다.
 * 예: GET  /api/tools/yebigun-helper/schedule?department=컴퓨터융합학부 → Core GET {core-path}/schedule?...
 *     POST /api/tools/yebigun-helper/chat {"mode":"GUIDE",...}         → Core POST {core-path}/chat
 * 엔드포인트마다 DTO를 만들지 않으므로 Core에 API가 늘어도 이 파일은 바꾸지 않는다.
 */
@RestController
@RequestMapping(YebigunHelperController.BASE)
public class YebigunHelperController {

    static final String BASE = "/api/tools/yebigun-helper";

    private final YebigunHelperCoreClient core;

    public YebigunHelperController(YebigunHelperCoreClient core) {
        this.core = core;
    }

    @RequestMapping(value = "/**", method = {RequestMethod.GET, RequestMethod.POST})
    public ResponseEntity<CommonResponse<JsonNode>> relay(HttpServletRequest request,
                                                          @RequestBody(required = false) JsonNode body) {
        String path = request.getRequestURI().substring(request.getContextPath().length() + BASE.length());
        if (!isSafe(path)) {   // 다른 도구 경로로 빠져나가지 못하게 (예: /../other-tool)
            return ResponseEntity.badRequest().body(CommonResponse.fail(400, "잘못된 경로입니다.", null));
        }

        CoreResult r = core.call(HttpMethod.valueOf(request.getMethod()), path, request.getQueryString(), body);
        if (r == null) {
            return ResponseEntity.status(502).body(CommonResponse.fail(502,
                    "Core에 연결하지 못했습니다. Core(" + core.target() + ")를 먼저 실행했는지 확인해 주세요.", null));
        }
        if (r.status() >= 200 && r.status() < 300) {
            return ResponseEntity.ok(CommonResponse.success(r.body()));
        }
        return ResponseEntity.status(r.status()).body(CommonResponse.fail(r.status(), message(r), r.body()));
    }

    /** 인코딩을 풀어 봐도 「..」 구간·빈 구간·역슬래시가 없는 경로만 넘긴다. */
    public static boolean isSafe(String rawPath) {
        if (rawPath.isEmpty()) {
            return false;
        }
        String p = UriUtils.decode(rawPath, StandardCharsets.UTF_8);
        return p.startsWith("/") && !p.contains("\\") && !p.contains("//")
                && !("/" + p + "/").contains("/../") && !("/" + p + "/").contains("/./");
    }

    /** FastAPI 오류 {"detail": "..."} 이면 그 문구를, 아니면 상태 코드에 맞는 기본 문구를 쓴다. */
    private static String message(CoreResult r) {
        JsonNode detail = r.body() == null ? null : r.body().get("detail");
        if (detail != null && detail.isTextual()) {
            return detail.asText();
        }
        return switch (r.status()) {
            case 404 -> "요청한 기능을 찾지 못했습니다.";
            case 422 -> "입력값이 올바르지 않습니다.";
            default -> "Core 처리 중 오류가 발생했습니다.";
        };
    }
}
