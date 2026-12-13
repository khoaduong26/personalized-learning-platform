-- Apply before starting Hibernate on a V1 database. No inferred assignments for past attempts.
CREATE TABLE attempt_questions (
    attempt_id BIGINT NOT NULL,
    display_order INT NOT NULL,
    question_id BIGINT NOT NULL,
    PRIMARY KEY (attempt_id, display_order),
    UNIQUE (attempt_id, question_id),
    FOREIGN KEY (attempt_id) REFERENCES assessment_attempts(id),
    FOREIGN KEY (question_id) REFERENCES questions(id)
);

ALTER TABLE assessment_attempts ADD COLUMN attempt_score DOUBLE;
ALTER TABLE assessment_attempts ADD COLUMN mastery_score DOUBLE;
ALTER TABLE assessment_attempts ADD COLUMN mastery_level VARCHAR(255);
ALTER TABLE assessment_attempts ADD COLUMN evidence_count BIGINT;
ALTER TABLE assessment_attempts ADD COLUMN distinct_question_count BIGINT;
ALTER TABLE assessment_attempts ADD COLUMN sufficient_evidence BOOLEAN;
ALTER TABLE assessment_attempts ADD COLUMN gap_status VARCHAR(255);
ALTER TABLE assessment_attempts ADD COLUMN step_status VARCHAR(255);
ALTER TABLE assessment_attempts ADD COLUMN practice_target DOUBLE;
ALTER TABLE assessment_attempts ADD COLUMN blockers VARCHAR(255);
