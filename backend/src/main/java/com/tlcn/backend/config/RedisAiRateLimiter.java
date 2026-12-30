package com.tlcn.backend.config;

import com.tlcn.backend.user.dto.UserSummary;
import java.time.Duration;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class RedisAiRateLimiter {
    private static final DefaultRedisScript<Long> INCREMENT_WITH_TTL = new DefaultRedisScript<>(
            "local n = redis.call('INCR', KEYS[1]); "
                    + "if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; return n;",
            Long.class);

    private final StringRedisTemplate redis;
    private final int limit;
    private final Duration window;

    public RedisAiRateLimiter(StringRedisTemplate redis,
            @Value("${app.redis.ai-generation-limit:5}") int limit,
            @Value("${app.redis.ai-generation-window:1m}") Duration window) {
        this.redis = redis;
        this.limit = Math.max(1, limit);
        this.window = window;
    }

    public void checkExerciseGeneration(UserSummary actor) {
        check(actor, "exercise");
    }

    public void checkLessonActivityGeneration(UserSummary actor) {
        check(actor, "lesson-activity");
    }

    private void check(UserSummary actor, String category) {
        String key = "edulearn:rate:ai-" + category + ":" + actor.role().name() + ":" + actor.id();
        final Long count;
        try {
            count = redis.execute(INCREMENT_WITH_TTL, List.of(key), Long.toString(Math.max(1, window.toSeconds())));
        } catch (RuntimeException exception) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Dịch vụ giới hạn lượt gọi AI hiện không khả dụng. Vui lòng thử lại sau.");
        }
        if (count == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Dịch vụ giới hạn lượt gọi AI hiện không khả dụng. Vui lòng thử lại sau.");
        }
        if (count > limit) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Bạn đã yêu cầu sinh bài quá nhiều lần. Vui lòng chờ rồi thử lại.");
        }
    }
}
