-- Read-only audit. A value of 70 alone does not prove default provenance.
SELECT s.id, s.path_id, s.target_score, s.status
FROM learning_steps s JOIN learning_paths p ON p.id = s.path_id
WHERE p.status = 'ACTIVE' AND s.status <> 'COMPLETED' AND s.target_score = 70;

SELECT m.id, m.student_id, m.lesson_id, m.mastery_score, m.mastery_level, g.id AS gap_id, g.status
FROM knowledge_mastery m LEFT JOIN knowledge_gaps g
  ON g.student_id = m.student_id AND g.lesson_id = m.lesson_id
WHERE (m.mastery_score >= 75 AND g.status <> 'RESOLVED')
   OR (m.mastery_score < 75 AND (g.id IS NULL OR g.status = 'RESOLVED'))
   OR (m.mastery_score = 0 AND m.mastery_level = 'NOT_STARTED');

SELECT student_id, lesson_id, COUNT(*) AS gap_count FROM knowledge_gaps
GROUP BY student_id, lesson_id HAVING COUNT(*) > 1;

SELECT a.id, a.learning_step_id FROM assessment_attempts a
WHERE a.status = 'IN_PROGRESS' AND NOT EXISTS
    (SELECT 1 FROM attempt_questions q WHERE q.attempt_id = a.id);
