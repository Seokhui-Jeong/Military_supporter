package kr.co.plani.sysncinsight.api.tools.yebigunhelper.dto;

/** 싱크인사이트 공통 응답 {success, code, message, data} (샘플 SAMPLE_CHATBOT_TOOL과 같은 모양). */
public record CommonResponse<T>(boolean success, String code, String message, T data) {

    public static <T> CommonResponse<T> success(T data) {
        return new CommonResponse<>(true, "200", "SUCCESS", data);
    }

    public static <T> CommonResponse<T> fail(int status, String message, T data) {
        return new CommonResponse<>(false, String.valueOf(status), message, data);
    }
}
