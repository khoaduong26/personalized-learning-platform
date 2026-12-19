package com.tlcn.backend.academic.service;

import com.tlcn.backend.academic.entity.Lesson;
import com.tlcn.backend.classroom.entity.Classroom;

public final class ClassroomLearningAccess {
    private ClassroomLearningAccess() {}

    public static boolean allows(Classroom classroom, Lesson lesson) {
        if (classroom == null || lesson == null || lesson.getTopic() == null
                || lesson.getTopic().getSubject() == null) return false;
        var owner = lesson.getTopic().getSubject().getOwner();
        return owner == null || owner.getId().equals(classroom.getTeacher().getId());
    }
}
