package com.tlcn.backend.classroom.dto;

import com.tlcn.backend.classroom.entity.Classroom;
import java.util.List;

public record ClassroomResponse(Long id, String name, String schoolYear, Long teacherId, String teacherName,
        int studentCount, List<Long> subjectIds) {
    public static ClassroomResponse from(Classroom classroom, int studentCount, List<Long> subjectIds) {
        return new ClassroomResponse(classroom.getId(), classroom.getName(), classroom.getSchoolYear(),
                classroom.getTeacher().getId(), classroom.getTeacher().getFullName(), studentCount, subjectIds);
    }
}
