package com.tlcn.backend.academic;

import com.tlcn.backend.academic.entity.Subject;
import com.tlcn.backend.academic.repository.ClassroomSubjectAssignmentRepository;
import com.tlcn.backend.academic.service.CurriculumAccessService;
import com.tlcn.backend.classroom.entity.Classroom;
import com.tlcn.backend.user.dto.UserSummary;
import com.tlcn.backend.user.entity.Role;
import com.tlcn.backend.user.entity.Student;
import com.tlcn.backend.user.entity.Teacher;
import com.tlcn.backend.user.repository.StudentRepository;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CurriculumAccessTests {
    private final StudentRepository students = mock(StudentRepository.class);
    private final ClassroomSubjectAssignmentRepository assignments = mock(ClassroomSubjectAssignmentRepository.class);
    private final CurriculumAccessService access = new CurriculumAccessService(students, assignments);

    private UserSummary actor(long id, Role role) {
        return new UserSummary(id, "Demo", "demo@example.invalid", role);
    }

    @Test void sharedAndOwnedProgramsRespectRoles() {
        Subject shared = mock(Subject.class);
        Subject owned = mock(Subject.class);
        Teacher owner = mock(Teacher.class);
        when(owned.getOwner()).thenReturn(owner);
        when(owner.getId()).thenReturn(7L);
        assertFalse(access.canView(shared, null));
        assertTrue(access.canView(shared, actor(7, Role.TEACHER)));
        assertTrue(access.canView(owned, actor(7, Role.TEACHER)));
        assertFalse(access.canView(owned, actor(8, Role.TEACHER)));
        assertTrue(access.canView(owned, actor(1, Role.ADMIN)));
        assertFalse(access.canView(shared, actor(9, Role.STUDENT)));
    }

    @Test void studentsNeedMembershipAndAnAssignment() {
        Subject owned = mock(Subject.class);
        Teacher owner = mock(Teacher.class);
        Student student = mock(Student.class);
        Classroom classroom = mock(Classroom.class);
        when(owned.getOwner()).thenReturn(owner);
        when(owned.getId()).thenReturn(20L);
        when(students.findById(9L)).thenReturn(Optional.of(student));
        when(classroom.getId()).thenReturn(30L);
        when(student.getClassrooms()).thenReturn(Set.of(classroom));
        var pupil = actor(9, Role.STUDENT);
        assertFalse(access.canView(owned, pupil));
        when(assignments.findBySubject_IdAndClassroom_IdIn(20L, Set.of(30L)))
                .thenReturn(List.of(mock(com.tlcn.backend.academic.entity.ClassroomSubjectAssignment.class)));
        assertTrue(access.canView(owned, pupil));
    }
}
