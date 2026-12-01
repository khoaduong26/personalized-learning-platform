package com.tlcn.backend.classroom.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record ClassroomRequest(
                @NotBlank @Size(max = 100) String name,
                @NotBlank @Pattern(regexp = "^\\d{4}-\\d{4}$", message = "Năm học cần theo dạng YYYY-YYYY.") String schoolYear,
                Long teacherId,
                @Size(max = 100) List<@NotNull Long> subjectIds) {
}
