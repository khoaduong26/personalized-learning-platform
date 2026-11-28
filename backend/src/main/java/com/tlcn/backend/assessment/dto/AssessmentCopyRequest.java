package com.tlcn.backend.assessment.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record AssessmentCopyRequest(@NotEmpty List<@NotNull Long> classroomIds) {
}
