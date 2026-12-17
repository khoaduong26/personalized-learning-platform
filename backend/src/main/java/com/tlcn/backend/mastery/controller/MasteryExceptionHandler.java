package com.tlcn.backend.mastery.controller;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice(basePackages = "com.tlcn.backend.mastery.controller")
public class MasteryExceptionHandler {
    private static final Logger log = LoggerFactory.getLogger(MasteryExceptionHandler.class);

    @ExceptionHandler(DataAccessException.class)
    ResponseEntity<?> dataAccessError(DataAccessException error) {
        log.error("Unable to load mastery data", error);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("code", "MASTERY_DATA_ERROR", "message", "Không tải được dữ liệu năng lực. Vui lòng thử lại."));
    }
}
