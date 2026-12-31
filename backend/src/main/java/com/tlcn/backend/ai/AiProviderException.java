package com.tlcn.backend.ai;

import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientResponseException;

/** User-facing provider errors omit response bodies, prompts and credentials. */
public class AiProviderException extends IllegalStateException {
    private AiProviderException(String message, RuntimeException cause) { super(message, cause); }

    public static AiProviderException from(String provider, RuntimeException cause) {
        return new AiProviderException(describe(provider, cause), cause);
    }

    public static AiProviderException both(RuntimeException primary, RuntimeException fallback) {
        var failure = new AiProviderException(describe("Gemini", primary) + " " + describe("DeepSeek", fallback), fallback);
        failure.addSuppressed(primary);
        return failure;
    }

    private static String describe(String provider, RuntimeException cause) {
        if (cause instanceof RestClientResponseException response) {
            int status = response.getStatusCode().value();
            if (status == 402) return provider + " trả HTTP 402. Kiểm tra số dư và thanh toán của tài khoản API.";
            if (status == 401 || status == 403) return provider + " trả HTTP " + status + ". Kiểm tra quyền của khóa API.";
            if (status == 429) return provider + " trả HTTP 429. Kiểm tra hạn mức hoặc thử lại sau.";
            return provider + " trả HTTP " + status + ". Kiểm tra model và cấu hình API.";
        }
        if (cause instanceof ResourceAccessException) return "Không kết nối được tới " + provider + ".";
        return provider + " chưa được cấu hình hoặc trả kết quả không hợp lệ.";
    }
}
