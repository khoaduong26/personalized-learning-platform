package com.tlcn.backend.academic.dto;

import jakarta.validation.constraints.NotNull;

public record ActivitySuggestionRequest(@NotNull LessonActivityRequest.Type type,
        @NotNull LessonActivityRequest.Difficulty difficulty) {}
