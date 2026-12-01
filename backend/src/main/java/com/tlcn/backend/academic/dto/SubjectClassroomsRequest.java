package com.tlcn.backend.academic.dto;

import jakarta.validation.constraints.NotNull;
import java.util.List;

public record SubjectClassroomsRequest(@NotNull List<@NotNull Long> classroomIds) {
}
