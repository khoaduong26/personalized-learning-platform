package com.tlcn.backend.academic.dto;

import java.util.List;

public record StudentClassroomCurriculumView(Long classroomId, String classroomName, String schoolYear,
        List<SubjectResponse> programs) {
}
