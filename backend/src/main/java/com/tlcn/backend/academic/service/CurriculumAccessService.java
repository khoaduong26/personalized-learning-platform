package com.tlcn.backend.academic.service;

import com.tlcn.backend.academic.entity.ClassroomSubjectAssignment;
import com.tlcn.backend.academic.entity.Subject;
import com.tlcn.backend.academic.repository.ClassroomSubjectAssignmentRepository;
import com.tlcn.backend.user.dto.UserSummary;
import com.tlcn.backend.user.entity.Role;
import com.tlcn.backend.user.entity.Student;
import com.tlcn.backend.user.repository.StudentRepository;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CurriculumAccessService {
    private final StudentRepository students;
    private final ClassroomSubjectAssignmentRepository assignments;

    public CurriculumAccessService(StudentRepository students,
            ClassroomSubjectAssignmentRepository assignments) {
        this.students = students;
        this.assignments = assignments;
    }

    @Transactional(readOnly = true)
    public boolean canView(Subject subject, UserSummary actor) {
        if (actor == null) return false;
        if (actor.role() == Role.ADMIN) return true;
        if (actor.role() == Role.TEACHER) {
            return subject.getOwner() == null || subject.getOwner().getId().equals(actor.id());
        }
        return actor.role() == Role.STUDENT && subject.getOwner() != null
                && isAssignedToStudent(subject.getId(), actor.id());
    }

    @Transactional(readOnly = true)
    public List<Subject> subjectsForStudent(Long studentId) {
        Student student = students.findById(studentId).orElse(null);
        if (student == null || student.getClassrooms().isEmpty()) return List.of();
        Set<Long> classroomIds = student.getClassrooms().stream().map(classroom -> classroom.getId())
                .collect(Collectors.toSet());
        return assignments.findByClassroom_IdIn(classroomIds).stream()
                .filter(assignment -> assignment.getSubject().getOwner() != null)
                .map(ClassroomSubjectAssignment::getSubject).distinct()
                .sorted(java.util.Comparator.comparing(Subject::getName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    private boolean isAssignedToStudent(Long subjectId, Long studentId) {
        Student student = students.findById(studentId).orElse(null);
        if (student == null || student.getClassrooms().isEmpty()) return false;
        Set<Long> classroomIds = student.getClassrooms().stream().map(classroom -> classroom.getId())
                .collect(Collectors.toSet());
        return assignments.findBySubject_IdAndClassroom_IdIn(subjectId, classroomIds).size() > 0;
    }
}
