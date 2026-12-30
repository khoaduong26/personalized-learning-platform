package com.tlcn.backend.exercise.controller;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;

class ExerciseExceptionHandlerTests {
    @Test void unavailableAiReturnsAnActionableMessage() {
        var response = new ExerciseExceptionHandler().requestError(new ResponseStatusException(
                HttpStatus.SERVICE_UNAVAILABLE, "Dịch vụ giới hạn lượt gọi AI hiện không khả dụng."));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, response.getStatusCode());
        assertEquals("AI_UNAVAILABLE", ((Map<?, ?>) response.getBody()).get("code"));
        assertEquals("Dịch vụ giới hạn lượt gọi AI hiện không khả dụng.",
                ((Map<?, ?>) response.getBody()).get("message"));
    }

    @Test void rateLimitIsDistinguishedFromProviderFailure() {
        var response = new ExerciseExceptionHandler().requestError(new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS));
        assertEquals("RATE_LIMITED", ((Map<?, ?>) response.getBody()).get("code"));
    }
}
