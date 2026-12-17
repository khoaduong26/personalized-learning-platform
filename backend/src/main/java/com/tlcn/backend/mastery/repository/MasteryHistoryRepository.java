package com.tlcn.backend.mastery.repository;

import com.tlcn.backend.mastery.entity.MasteryHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface MasteryHistoryRepository extends JpaRepository<MasteryHistory, Long> {
    List<MasteryHistory> findByMasteryIdOrderByRecordedAtAsc(Long masteryId);

    // Compare canonical sources as bytes because existing MySQL columns can use different collations.
    @Query(value = """
            SELECT DISTINCT a.id
            FROM mastery_history h
            JOIN knowledge_mastery m ON m.id = h.mastery_id
            JOIN assessment_attempts a ON a.student_id = m.student_id AND a.classroom_id = m.classroom_id
            WHERE h.mastery_id = :masteryId AND a.status = 'SUBMITTED'
              AND ((a.assessment_id IS NOT NULL AND CAST(h.trigger_source AS BINARY) =
                     CAST(CONCAT('ASSESSMENT_', CAST(a.id AS CHAR)) AS BINARY))
                OR (a.learning_step_id IS NOT NULL AND CAST(h.trigger_source AS BINARY) =
                     CAST(CONCAT('LEARNING_STEP_', CAST(a.learning_step_id AS CHAR),
                                 '_ATTEMPT_', CAST(a.id AS CHAR)) AS BINARY)))
            """, nativeQuery = true)
    List<Long> verifiedAttemptIds(@Param("masteryId") Long masteryId);

    long countByMasteryId(Long masteryId);

    boolean existsByMasteryIdAndTriggerSource(Long masteryId, String triggerSource);
}
