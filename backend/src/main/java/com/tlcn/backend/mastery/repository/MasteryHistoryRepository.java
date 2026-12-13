package com.tlcn.backend.mastery.repository;

import com.tlcn.backend.mastery.entity.MasteryHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface MasteryHistoryRepository extends JpaRepository<MasteryHistory, Long> {
    List<MasteryHistory> findByMasteryIdOrderByRecordedAtAsc(Long masteryId);

    // Only canonical history entries tied to a submitted attempt of the same learner are evidence.
    @org.springframework.data.jpa.repository.Query("""
            select a.id from MasteryHistory h join AssessmentAttempt a on a.student.id = h.mastery.student.id
            where h.mastery.id = :masteryId and a.status = com.tlcn.backend.assessment.entity.AttemptStatus.SUBMITTED
              and ((a.assessment is not null and h.triggerSource = concat('ASSESSMENT_', cast(a.id as string)))
                or (a.learningStep is not null and h.triggerSource = concat('LEARNING_STEP_',
                    cast(a.learningStep.id as string), '_ATTEMPT_', cast(a.id as string))))
            """)
    List<Long> verifiedAttemptIds(Long masteryId);

    long countByMasteryId(Long masteryId);

    boolean existsByMasteryIdAndTriggerSource(Long masteryId, String triggerSource);
}
