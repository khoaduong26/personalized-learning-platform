package com.tlcn.backend.assessment.repository;

import com.tlcn.backend.assessment.entity.StudentAnswer;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface StudentAnswerRepository extends JpaRepository<StudentAnswer, Long> {
    List<StudentAnswer> findByAttemptId(Long attemptId);

    List<StudentAnswer> findByAttemptIdInAndQuestionLessonIdAndAwardedScoreIsNotNull(
            List<Long> attemptIds, Long lessonId);

    Optional<StudentAnswer> findByAttemptIdAndQuestionId(Long attemptId, Long questionId);
}
