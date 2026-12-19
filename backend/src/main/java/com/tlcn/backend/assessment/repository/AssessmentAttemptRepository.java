package com.tlcn.backend.assessment.repository;

import com.tlcn.backend.assessment.entity.AssessmentAttempt;
import com.tlcn.backend.assessment.entity.AttemptStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface AssessmentAttemptRepository extends JpaRepository<AssessmentAttempt, Long> {
    List<AssessmentAttempt> findByStudentIdOrderByStartedAtDesc(Long studentId);
    List<AssessmentAttempt> findByClassroomId(Long classroomId);

    Optional<AssessmentAttempt> findByIdAndStudentId(Long id, Long studentId);

    Optional<AssessmentAttempt> findFirstByAssessment_IdAndStudent_IdAndStatusOrderByStartedAtDesc(
            Long assessmentId, Long studentId, AttemptStatus status);

    long countByAssessment_IdAndStudent_Id(Long assessmentId, Long studentId);
    long countByAssessment_IdAndStudent_IdAndStatus(Long assessmentId, Long studentId, AttemptStatus status);

    boolean existsByAssignedQuestions_Id(Long questionId);

    Optional<AssessmentAttempt> findFirstByLearningStepIdAndStudentIdAndStatusOrderByStartedAtDesc(
            Long stepId, Long studentId, AttemptStatus status);

    boolean existsByAnswers_Question_Id(Long questionId);

    boolean existsByAssessmentId(Long assessmentId);
}
