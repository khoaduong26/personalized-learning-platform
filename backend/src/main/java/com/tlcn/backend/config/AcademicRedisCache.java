package com.tlcn.backend.config;

import java.time.Duration;
import java.util.List;
import java.util.function.Supplier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.JavaType;
import tools.jackson.databind.json.JsonMapper;

/** Redis cache for read-heavy curriculum responses. Authorization must be checked before calling this cache. */
@Component
public class AcademicRedisCache {
    private static final String VERSION_KEY = "edulearn:academic:cache-version";
    private final StringRedisTemplate redis;
    private final JsonMapper mapper;
    private final Duration ttl;

    public AcademicRedisCache(StringRedisTemplate redis, JsonMapper mapper,
            @Value("${app.redis.academic-cache-ttl:10m}") Duration ttl) {
        this.redis = redis;
        this.mapper = mapper;
        this.ttl = ttl;
    }

    public <T> T get(String key, Class<T> type, Supplier<T> loader) {
        return get(key, mapper.constructType(type), loader);
    }

    public <T> List<T> getList(String key, Class<T> elementType, Supplier<List<T>> loader) {
        JavaType type = mapper.getTypeFactory().constructCollectionType(List.class, elementType);
        return get(key, type, loader);
    }

    public void invalidateAll() {
        if (TransactionSynchronizationManager.isSynchronizationActive()
                && TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    incrementVersion();
                }
            });
            return;
        }
        incrementVersion();
    }

    private void incrementVersion() {
        try {
            redis.opsForValue().increment(VERSION_KEY);
        } catch (RuntimeException ignored) {
            // Cache invalidation must not fail a committed curriculum update when Redis is unavailable.
        }
    }

    private <T> T get(String key, JavaType type, Supplier<T> loader) {
        String redisKey;
        try {
            String version = redis.opsForValue().get(VERSION_KEY);
            redisKey = "edulearn:academic:v" + (version == null ? "0" : version) + ":" + key;
            String cached = redis.opsForValue().get(redisKey);
            if (cached != null) return mapper.readValue(cached, type);
        } catch (RuntimeException exception) {
            return loader.get();
        }

        T result = loader.get();
        try {
            redis.opsForValue().set(redisKey, mapper.writeValueAsString(result), ttl);
        } catch (RuntimeException ignored) {
            // Redis is an optimization; MySQL remains the source of truth.
        }
        return result;
    }
}
