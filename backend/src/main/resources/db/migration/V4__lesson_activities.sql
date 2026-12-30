-- MySQL. Apply before starting with DB_DDL_AUTO=validate on an existing database.
CREATE TABLE lesson_activities (
    lesson_id BIGINT NOT NULL,
    display_order INT NOT NULL,
    type VARCHAR(24) NOT NULL,
    prompt VARCHAR(300) NOT NULL,
    hint VARCHAR(300),
    difficulty VARCHAR(24) NOT NULL,
    activity_config TEXT NOT NULL,
    PRIMARY KEY (lesson_id, display_order),
    CONSTRAINT fk_lesson_activities_lesson FOREIGN KEY (lesson_id) REFERENCES lessons(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
