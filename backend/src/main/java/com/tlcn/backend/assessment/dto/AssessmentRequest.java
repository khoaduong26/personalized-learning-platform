package com.tlcn.backend.assessment.dto;

import com.tlcn.backend.assessment.entity.AssessmentType;
import jakarta.validation.constraints.*;
import java.util.List;

public record AssessmentRequest(
                @NotBlank @Size(max = 180) String title,
                @NotNull AssessmentType type,
                @Min(1) @Max(240) Integer durationMinutes,
                @Min(1) Integer maxAttempts,
                @NotEmpty List<@NotNull Long> questionIds,
                @NotNull List<@NotNull Long> classroomIds) {
        public AssessmentRequest(String title, AssessmentType type, Integer durationMinutes,
                List<Long> questionIds, List<Long> classroomIds) {
                this(title, type, durationMinutes, null, questionIds, classroomIds);
        }
}
