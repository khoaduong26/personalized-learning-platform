package com.tlcn.backend.mastery;

import static org.junit.jupiter.api.Assertions.*;

import java.sql.DriverManager;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;

class MasteryMigrationTests {
    @Test void additiveMigrationPreservesLegacyRows() throws Exception {
        try (var connection = DriverManager.getConnection("jdbc:h2:mem:masteryMigration;MODE=MySQL");
                var sql = connection.createStatement()) {
            sql.execute("create table assessment_attempts(id bigint primary key, status varchar(20))");
            sql.execute("create table questions(id bigint primary key)");
            sql.execute("create table learning_steps(id bigint primary key, status varchar(20), target_score double)");
            sql.execute("insert into assessment_attempts values(1, 'SUBMITTED')");
            sql.execute("insert into learning_steps values(1,'COMPLETED',70),(2,'IN_PROGRESS',85)");
            ScriptUtils.executeSqlScript(connection, new ClassPathResource(
                    "db/migration/V2__attempt_questions_and_practice_result.sql"));
            try (var attempts = sql.executeQuery("select * from assessment_attempts")) {
                assertTrue(attempts.next());
                assertEquals("SUBMITTED", attempts.getString("status"));
                assertNull(attempts.getObject("evidence_count"));
                assertNull(attempts.getObject("mastery_score"));
            }
            try (var steps = sql.executeQuery("select * from learning_steps order by id")) {
                assertTrue(steps.next());
                assertEquals("COMPLETED", steps.getString("status"));
                assertEquals(70, steps.getDouble("target_score"));
                assertTrue(steps.next());
                assertEquals(85, steps.getDouble("target_score"));
            }
            try (var assigned = sql.executeQuery("select * from attempt_questions")) {
                assertFalse(assigned.next());
            }
        }
    }
}
