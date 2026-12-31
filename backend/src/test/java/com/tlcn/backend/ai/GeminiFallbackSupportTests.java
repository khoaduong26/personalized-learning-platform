package com.tlcn.backend.ai;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.HttpClientErrorException;
import static org.junit.jupiter.api.Assertions.*;

class GeminiFallbackSupportTests {
    private RuntimeException response(HttpStatus status, String body) {
        return HttpClientErrorException.create(status, status.getReasonPhrase(), new HttpHeaders(),
                body.getBytes(StandardCharsets.UTF_8), StandardCharsets.UTF_8);
    }

    @Test void paymentRequiredCanUseFallbackWithoutResponseBody() {
        assertTrue(GeminiFallbackSupport.shouldUseDeepSeek(response(HttpStatus.PAYMENT_REQUIRED, "")));
    }

    @Test void forbiddenOnlyFallsBackForQuotaOrBilling() {
        assertFalse(GeminiFallbackSupport.shouldUseDeepSeek(response(HttpStatus.FORBIDDEN, "permission denied")));
        assertTrue(GeminiFallbackSupport.shouldUseDeepSeek(response(HttpStatus.FORBIDDEN, "quota exceeded")));
    }

    @Test void combinedFailureIdentifiesProvidersWithoutResponseBodies() {
        var failure = AiProviderException.both(response(HttpStatus.PAYMENT_REQUIRED, "private primary body"),
                response(HttpStatus.PAYMENT_REQUIRED, "private fallback body"));
        assertTrue(failure.getMessage().contains("Gemini trả HTTP 402"));
        assertTrue(failure.getMessage().contains("DeepSeek trả HTTP 402"));
        assertFalse(failure.getMessage().contains("private"));
    }
}
