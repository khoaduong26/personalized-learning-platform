-- MySQL. Apply once to an existing database before starting the updated backend.
-- Backfill only records whose complete history identifies a single classroom.
ALTER TABLE assessment_attempts ADD COLUMN classroom_id BIGINT NULL,
    ADD CONSTRAINT fk_attempt_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms(id);
ALTER TABLE knowledge_mastery ADD COLUMN classroom_id BIGINT NULL,
    ADD CONSTRAINT fk_mastery_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms(id),
    ADD UNIQUE KEY uq_mastery_student_lesson_class (student_id, lesson_id, classroom_id);
ALTER TABLE knowledge_gaps ADD COLUMN classroom_id BIGINT NULL,
    ADD CONSTRAINT fk_gap_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms(id);

-- The old two-column unique index prevents separate records for different classes.
SET @old_mastery_index = (
    SELECT index_name FROM information_schema.statistics
    WHERE table_schema = DATABASE() AND table_name = 'knowledge_mastery' AND non_unique = 0
    GROUP BY index_name
    HAVING GROUP_CONCAT(column_name ORDER BY seq_in_index) IN ('student_id,lesson_id', 'lesson_id,student_id')
    LIMIT 1
);
SET @drop_mastery_index = IF(@old_mastery_index IS NULL, 'SELECT 1',
    CONCAT('ALTER TABLE knowledge_mastery DROP INDEX `', REPLACE(@old_mastery_index, '`', '``'), '`'));
PREPARE mastery_index_statement FROM @drop_mastery_index;
EXECUTE mastery_index_statement;
DEALLOCATE PREPARE mastery_index_statement;

UPDATE assessment_attempts a
JOIN (SELECT assessment_id, MIN(classroom_id) AS classroom_id FROM assessment_classrooms
      GROUP BY assessment_id HAVING COUNT(DISTINCT classroom_id) = 1) c ON c.assessment_id = a.assessment_id
SET a.classroom_id = c.classroom_id WHERE a.learning_step_id IS NULL;

UPDATE assessment_attempts a
JOIN learning_steps s ON s.id = a.learning_step_id
JOIN learning_paths p ON p.id = s.path_id
SET a.classroom_id = p.classroom_id WHERE a.learning_step_id IS NOT NULL;

UPDATE knowledge_mastery m
JOIN (
    SELECT h.mastery_id, MIN(h.id) AS first_history_id, MIN(a.student_id) AS student_id, MIN(a.classroom_id) AS classroom_id
    FROM mastery_history h
    LEFT JOIN assessment_attempts a ON a.status = 'SUBMITTED' AND (
        (a.assessment_id IS NOT NULL AND h.trigger_source = CONCAT('ASSESSMENT_', a.id)) OR
        (a.learning_step_id IS NOT NULL AND h.trigger_source = CONCAT('LEARNING_STEP_', a.learning_step_id, '_ATTEMPT_', a.id))
    )
    GROUP BY h.mastery_id
    HAVING COUNT(*) = COUNT(a.classroom_id) AND COUNT(DISTINCT a.classroom_id) = 1
       AND COUNT(DISTINCT a.student_id) = 1
) scoped_history ON scoped_history.mastery_id = m.id AND scoped_history.student_id = m.student_id
JOIN mastery_history first_history ON first_history.id = scoped_history.first_history_id AND first_history.old_score IS NULL
SET m.classroom_id = scoped_history.classroom_id;

UPDATE knowledge_gaps g
JOIN knowledge_mastery m ON m.student_id = g.student_id AND m.lesson_id = g.lesson_id
SET g.classroom_id = m.classroom_id WHERE m.classroom_id IS NOT NULL;
