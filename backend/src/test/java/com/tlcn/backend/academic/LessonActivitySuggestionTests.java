package com.tlcn.backend.academic;

import com.tlcn.backend.academic.dto.ActivitySuggestionRequest;
import com.tlcn.backend.academic.dto.LessonActivityRequest;
import com.tlcn.backend.academic.entity.Lesson;
import com.tlcn.backend.academic.service.LessonActivityCodec;
import com.tlcn.backend.academic.service.LessonActivitySuggestionService;
import com.tlcn.backend.ai.DeepSeekChatClient;
import com.tlcn.backend.config.RedisAiRateLimiter;
import com.tlcn.backend.user.dto.UserSummary;
import com.tlcn.backend.user.entity.Role;
import jakarta.validation.Validation;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

class LessonActivitySuggestionTests {
    private static final jakarta.validation.ValidatorFactory FACTORY = Validation.buildDefaultValidatorFactory();
    private final DeepSeekChatClient ai = mock(DeepSeekChatClient.class);
    private final RedisAiRateLimiter limiter = mock(RedisAiRateLimiter.class);
    private final JsonMapper mapper = JsonMapper.builder().build();
    private final LessonActivitySuggestionService service = new LessonActivitySuggestionService(ai, mapper,
            FACTORY.getValidator(), new LessonActivityCodec(mapper), limiter);
    private final Lesson lesson = new Lesson("Phép cộng", "Toán lớp 2", "Cộng hai số", null);
    private final UserSummary actor = new UserSummary(1L, "Demo", "demo@example.invalid", Role.ADMIN);
    private final ActivitySuggestionRequest request = new ActivitySuggestionRequest(
            LessonActivityRequest.Type.CHOICE, LessonActivityRequest.Difficulty.FOUNDATION);

    @AfterAll static void closeValidator() { FACTORY.close(); }

    @Test void validSuggestionIsReturnedWithoutSaving() {
        when(ai.isConfigured()).thenReturn(true);
        when(ai.completeJson(anyString())).thenReturn("""
                {"type":"CHOICE","difficulty":"FOUNDATION","prompt":"2 + 2 = ?",
                 "hint":"Đếm thêm 2","options":["4","5"],"correctIndex":0}
                """);
        var result = service.suggest(lesson, request, actor);
        assertEquals(0, result.correctIndex());
        assertTrue(lesson.getActivities().isEmpty());
        verify(limiter).checkLessonActivityGeneration(actor);
    }

    @Test void missingConfigurationDoesNotCallProviderOrLimiter() {
        var error = assertThrows(ResponseStatusException.class, () -> service.suggest(lesson, request, actor));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, error.getStatusCode());
        verify(ai, never()).completeJson(anyString());
        verifyNoInteractions(limiter);
    }

    @Test void invalidJsonWrongTypeAndInvalidAnswerAreRejected() {
        when(ai.isConfigured()).thenReturn(true);
        for (String json : new String[] { "invalid", """
                {"type":"NUMBER","difficulty":"FOUNDATION","prompt":"2 + 2","answer":4}
                """, """
                {"type":"CHOICE","difficulty":"FOUNDATION","prompt":"2 + 2 = ?",
                 "options":["4","5"],"correctIndex":9}
                """ }) {
            when(ai.completeJson(anyString())).thenReturn(json);
            var error = assertThrows(ResponseStatusException.class, () -> service.suggest(lesson, request, actor));
            assertEquals(HttpStatus.BAD_GATEWAY, error.getStatusCode());
        }
    }

    @Test void rateLimitFailurePreventsProviderCall() {
        when(ai.isConfigured()).thenReturn(true);
        doThrow(new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS))
                .when(limiter).checkLessonActivityGeneration(actor);
        var error = assertThrows(ResponseStatusException.class, () -> service.suggest(lesson, request, actor));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, error.getStatusCode());
        verify(ai, never()).completeJson(anyString());
    }
}
