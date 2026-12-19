package com.tlcn.backend.assessment;

import com.tlcn.backend.assessment.entity.Assessment;
import com.tlcn.backend.assessment.entity.AssessmentAttempt;
import com.tlcn.backend.assessment.entity.AttemptStatus;
import com.tlcn.backend.assessment.repository.AssessmentAttemptRepository;
import com.tlcn.backend.assessment.service.AssessmentReviewPolicy;
import com.tlcn.backend.user.dto.UserSummary;
import com.tlcn.backend.user.entity.Role;
import com.tlcn.backend.user.entity.Student;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AssessmentReviewPolicyTests {
    @Test void answersStayHiddenUntilAllSubmittedAttemptsAreUsed() {
        var repository = mock(AssessmentAttemptRepository.class);
        var policy = new AssessmentReviewPolicy(repository);
        var attempt = mock(AssessmentAttempt.class);
        var assessment = mock(Assessment.class);
        var student = mock(Student.class);
        var actor = new UserSummary(7L, "Student", "student@example.invalid", Role.STUDENT);
        when(attempt.getStatus()).thenReturn(AttemptStatus.SUBMITTED);
        when(attempt.getStudent()).thenReturn(student);
        when(student.getId()).thenReturn(7L);
        when(attempt.getAssessment()).thenReturn(assessment);
        when(assessment.getId()).thenReturn(9L);
        when(assessment.getMaxAttempts()).thenReturn(2);
        when(repository.countByAssessment_IdAndStudent_IdAndStatus(9L, 7L, AttemptStatus.SUBMITTED))
                .thenReturn(1L, 2L);

        assertFalse(policy.mayReveal(attempt, actor));
        assertTrue(policy.mayReveal(attempt, actor));
        when(assessment.getMaxAttempts()).thenReturn(null);
        assertFalse(policy.mayReveal(attempt, actor));
        when(attempt.getStatus()).thenReturn(AttemptStatus.IN_PROGRESS);
        assertFalse(policy.mayReveal(attempt, actor));
    }
}
