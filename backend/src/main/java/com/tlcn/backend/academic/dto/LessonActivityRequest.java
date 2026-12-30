package com.tlcn.backend.academic.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;

public record LessonActivityRequest(
        @NotNull Type type, @NotBlank @Size(max = 300) String prompt,
        @Size(max = 300) String hint, @NotNull Difficulty difficulty,
        @Size(max = 4) List<@NotBlank @Size(max = 120) String> options,
        Integer correctIndex, Integer answer, Integer start, Integer end,
        @Valid @Size(max = 6) List<Pair> pairs) {
    public enum Type { CHOICE, NUMBER, MATCHING, NUMBER_LINE, ABACUS }
    public enum Difficulty { FOUNDATION, STANDARD, CHALLENGE }
    public record Pair(@NotBlank @Size(max = 120) String left, @NotBlank @Size(max = 120) String right) {}
}
