package com.tlcn.backend.exercise.controller;

import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice(basePackages = "com.tlcn.backend.exercise.controller")
public class ExerciseExceptionHandler {
    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<?> requestError(ResponseStatusException error) {
        int status = error.getStatusCode().value();
        String code = switch (status) {
            case 401 -> "UNAUTHORIZED";
            case 403 -> "FORBIDDEN";
            case 404 -> "NOT_FOUND";
            case 409 -> "CONFLICT";
            case 429 -> "RATE_LIMITED";
            case 503 -> "AI_UNAVAILABLE";
            case 502 -> "AI_GENERATION_FAILED";
            default -> "INVALID_REQUEST";
        };
        return ResponseEntity.status(error.getStatusCode()).body(Map.of("code", code,
                "message", error.getReason() == null ? "Yêu cầu không hợp lệ." : error.getReason()));
    }
}
