package com.tlcn.backend.mastery;

import static org.junit.jupiter.api.Assertions.*;

import com.tlcn.backend.academic.entity.*;
import com.tlcn.backend.assessment.dto.AnswerRequest;
import com.tlcn.backend.assessment.entity.*;
import com.tlcn.backend.assessment.service.AttemptService;
import com.tlcn.backend.exercise.entity.StepExercise;
import com.tlcn.backend.exercise.service.ExerciseService;
import com.tlcn.backend.classroom.entity.Classroom;
import com.tlcn.backend.assessment.dto.QuestionRequest;
import com.tlcn.backend.assessment.service.AssessmentService;
import com.tlcn.backend.learningpath.entity.*;
import com.tlcn.backend.learningpath.service.LearningPathService;
import com.tlcn.backend.mastery.entity.*;
import com.tlcn.backend.mastery.service.MasteryService;
import com.tlcn.backend.mastery.service.MasteryPolicy;
import com.tlcn.backend.user.dto.UserSummary;
import com.tlcn.backend.user.entity.Student;
import com.tlcn.backend.user.entity.Teacher;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import org.springframework.test.context.transaction.TestTransaction;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class MasteryFlowTests {
    @Autowired EntityManager em;
    @Autowired AttemptService attempts;
    @Autowired MasteryService mastery;
    @Autowired LearningPathService paths;
    @Autowired ExerciseService exercises;
    @Autowired AssessmentService assessments;
    Student student;
    UserSummary actor;
    LearningPath path;
    LearningStep step;
    Lesson lesson;

    @BeforeEach
    void setup() {
        student = new Student();
        student.setFullName("Test");
        student.setEmail(java.util.UUID.randomUUID() + "@example.invalid");
        student.setPassword("test");
        em.persist(student);
        actor = UserSummary.from(student);
        Subject subject = new Subject("Math");
        em.persist(subject);
        Topic topic = new Topic("Addition", subject);
        em.persist(topic);
        lesson = new Lesson("Add", null, topic);
        em.persist(lesson);
        path = new LearningPath();
        path.setStudent(student);
        em.persist(path);
        step = addStep();
        step.setStatus(LearningStepStatus.IN_PROGRESS);
    }

    LearningStep addStep() {
        LearningStep item = new LearningStep();
        item.setLesson(lesson);
        item.setPath(path);
        item.setStepOrder(path.getSteps().size() + 1);
        path.getSteps().add(item);
        em.persist(item);
        return item;
    }

    void addQuestions(int count) {
        for (int i = 0; i < count; i++) {
            ShortAnswerQuestion q = new ShortAnswerQuestion();
            q.setContent(i + " + 0");
            q.setCorrectAnswer("yes");
            q.setDifficulty(Difficulty.EASY);
            q.setScore(1.0);
            q.setApprovalStatus(ApprovalStatus.APPROVED);
            q.setLesson(lesson);
            em.persist(q);
            StepExercise exercise = new StepExercise();
            exercise.setQuestion(q);
            exercise.setStep(step);
            step.getExercises().add(exercise);
            em.persist(exercise);
        }
    }

    AssessmentAttempt start() {
        return attempts.startExercise(step.getId(), actor);
    }

    AssessmentAttempt submit(int correct, int answered) {
        AssessmentAttempt attempt = start();
        int i = 0;
        for (Question question : attempts.questionsForAttempt(attempt)) {
            String value = i < correct ? "yes" : i < answered ? "no" : " ";
            attempts.saveAnswer(attempt.getId(), new AnswerRequest(question.getId(), null, null, value), actor);
            i++;
        }
        return attempts.submit(attempt.getId(), actor);
    }

    KnowledgeMastery record() {
        return mastery.profile(actor.id()).getFirst();
    }

    KnowledgeGap gap() {
        return mastery.gaps(actor.id()).getFirst();
    }

    @Test void firstScoreIsProvisional() {
        addQuestions(5);
        submit(4, 5);
        assertEquals(80, record().getMasteryScore());
        assertEquals(1, record().getEvidenceCount());
        assertEquals(5, record().getDistinctQuestionCount());
        assertFalse(record().isSufficientEvidence());
        assertTrue(mastery.gaps(actor.id()).isEmpty());
        assertEquals(LearningStepStatus.IN_PROGRESS, step.getStatus());
    }

    @Test void evaluatedZero() {
        addQuestions(5);
        submit(0, 5);
        assertEquals(MasteryLevel.BEGINNING, record().getMasteryLevel());
        assertEquals(GapPriority.HIGH, gap().getPriority());
    }

    @Test void lowMasteryBlocksProgress() {
        addQuestions(5);
        submit(1, 5);
        submit(4, 5);
        assertEquals(50, record().getMasteryScore());
        assertEquals(LearningStepStatus.IN_PROGRESS, step.getStatus());
        assertEquals(GapStatus.IN_REMEDIATION, gap().getStatus());
    }

    @Test void unlockOnlyNext() {
        LearningStep next = addStep();
        LearningStep last = addStep();
        addQuestions(10);
        submit(6, 10);
        submit(9, 10);
        assertEquals(75, record().getMasteryScore());
        assertEquals(GapStatus.RESOLVED, gap().getStatus());
        assertEquals(LearningStepStatus.IN_PROGRESS, next.getStatus());
        assertEquals(LearningStepStatus.LOCKED, last.getStatus());
    }

    @Test void errorsAreIndependent() {
        addQuestions(10);
        submit(10, 10);
        submit(9, 10);
        assertEquals(95, record().getMasteryScore());
        assertEquals(MasteryLevel.MASTERED, record().getMasteryLevel());
        assertEquals(1, mastery.errors(actor.id()).size());
        assertTrue(mastery.gaps(actor.id()).isEmpty());
        assertEquals(LearningPathStatus.COMPLETED, path.getStatus());
    }

    @Test void repeatedQuestionCannotComplete() {
        addQuestions(1);
        submit(1, 1);
        submit(1, 1);
        assertEquals(LearningStepStatus.IN_PROGRESS, step.getStatus());
    }

    @Test void blanksStayInDenominator() {
        addQuestions(5);
        submit(2, 2);
        assertEquals(40, record().getMasteryScore());
        assertEquals(2, record().getDistinctQuestionCount());
        assertEquals(GapPriority.MEDIUM, gap().getPriority());
    }

    @Test void newApprovalDoesNotChangeAssignment() {
        addQuestions(5);
        var attempt = start();
        addQuestions(1);
        em.flush();
        em.clear();
        assertEquals(5, attempts.questionsForAttempt(attempts.get(attempt.getId(), actor)).size());
    }

    @Test void lockedBeforeSubmit() {
        addQuestions(1);
        var attempt = start();
        step.setStatus(LearningStepStatus.LOCKED);
        assertThrows(ResponseStatusException.class, () -> attempts.submit(attempt.getId(), actor));
        assertTrue(mastery.profile(actor.id()).isEmpty());
    }

    @Test void cannotCompleteManually() {
        assertThrows(ResponseStatusException.class, () -> paths.updateStepStatus(actor.id(), path.getId(),
                step.getId(), LearningStepStatus.COMPLETED, actor));
    }

    @Test void duplicateSubmission() {
        addQuestions(1);
        var attempt = submit(0, 1);
        mastery.analyze(attempt);
        assertThrows(ResponseStatusException.class, () -> attempts.submit(attempt.getId(), actor));
        assertEquals(1, mastery.history(record().getId()).size());
    }
    @Test void noQuestionsNoData() {
        assertThrows(ResponseStatusException.class, this::start);
        assertTrue(mastery.profile(actor.id()).isEmpty());
        assertTrue(mastery.gaps(actor.id()).isEmpty());
    }

    @Test void boundaries() {
        assertEquals(MasteryLevel.NOT_STARTED, MasteryPolicy.level(null));
        assertEquals(MasteryLevel.DEVELOPING, MasteryPolicy.level(74.99));
        assertEquals(MasteryLevel.PROFICIENT, MasteryPolicy.level(75.0));
        assertEquals(MasteryLevel.PROFICIENT, MasteryPolicy.level(89.99));
        assertEquals(MasteryLevel.MASTERED, MasteryPolicy.level(90.0));
        assertFalse(MasteryPolicy.blockers(74.99, null, 90, true, null).isEmpty());
        assertFalse(MasteryPolicy.blockers(80, 85.0, 90, true, null).isEmpty());
        assertTrue(MasteryPolicy.blockers(75, null, 75, true, null).isEmpty());
        assertFalse(MasteryPolicy.blockers(75, null, 75, true, GapStatus.IDENTIFIED).isEmpty());
    }

    @Test void legacyScoreDoesNotInventEvidence() {
        addQuestions(5);
        KnowledgeMastery old = new KnowledgeMastery();
        old.setStudent(student);
        old.setLesson(lesson);
        old.setMasteryScore(70.0);
        old.setMasteryLevel(MasteryLevel.DEVELOPING);
        em.persist(old);
        KnowledgeGap existing = new KnowledgeGap();
        existing.setLesson(lesson);
        existing.setStudent(student);
        existing.setPriority(GapPriority.LOW);
        existing.setStatus(GapStatus.IN_REMEDIATION);
        em.persist(existing);
        step.setTargetScore(70.0);
        submit(4, 5);
        assertEquals(75, record().getMasteryScore());
        assertEquals(1, record().getEvidenceCount());
        assertEquals(GapStatus.IN_REMEDIATION, gap().getStatus());
        assertEquals(LearningStepStatus.IN_PROGRESS, step.getStatus());
        assertEquals(70, step.getTargetScore());
    }

    @Test void resolvedGapDoesNotPreventRetry() {
        addQuestions(20);
        submit(17, 20);
        KnowledgeGap existing = new KnowledgeGap();
        existing.setLesson(lesson);
        existing.setStudent(student);
        existing.setPriority(GapPriority.LOW);
        em.persist(existing);
        var result = submit(13, 20).getPracticeResult();
        assertEquals(75, result.masteryScore());
        assertEquals("LOW_ATTEMPT", result.blockers());
        assertEquals(GapStatus.RESOLVED, gap().getStatus());
        assertEquals(LearningStepStatus.IN_PROGRESS, step.getStatus());
        submit(20, 20);
        assertEquals(LearningPathStatus.COMPLETED, path.getStatus());
    }

    @Test void archivedBeforeSubmit() {
        addQuestions(1);
        var attempt = start();
        path.setStatus(LearningPathStatus.ARCHIVED);
        assertThrows(ResponseStatusException.class, () -> attempts.submit(attempt.getId(), actor));
    }

    @Test void foreignQuestionRejected() {
        addQuestions(1);
        var attempt = start();
        addQuestions(1);
        Long extra = step.getExercises().getLast().getQuestion().getId();
        assertThrows(ResponseStatusException.class, () -> attempts.saveAnswer(attempt.getId(),
                new AnswerRequest(extra, null, null, "yes"), actor));
    }
    private void externalAssessment(int correct) {
        Teacher teacher = new Teacher();
        teacher.setFullName("Teacher");
        teacher.setEmail(java.util.UUID.randomUUID() + "@example.invalid");
        teacher.setPassword("test");
        em.persist(teacher);
        Assessment assessment = new Assessment();
        assessment.setTitle("Test");
        assessment.setType(AssessmentType.DIAGNOSTIC);
        assessment.setTeacher(teacher);
        step.getExercises().forEach(item -> assessment.getQuestions().add(item.getQuestion()));
        em.persist(assessment);
        AssessmentAttempt attempt = new AssessmentAttempt();
        attempt.setStudent(student);
        attempt.setAssessment(assessment);
        attempt.getAssignedQuestions().addAll(assessment.getQuestions());
        em.persist(attempt);
        for (Question question : assessment.getQuestions()) {
            attempts.saveAnswer(attempt.getId(), new AnswerRequest(question.getId(), null, null,
                    correct-- > 0 ? "yes" : "no"), actor);
        }
        attempts.submit(attempt.getId(), actor);
    }

    @Test void multiLessonAssessmentPreservesRemediation() {
        addQuestions(5);
        submit(1, 5);
        Lesson other = new Lesson("Other", null, lesson.getTopic());
        em.persist(other);
        addQuestions(1);
        step.getExercises().getLast().getQuestion().setLesson(other);
        externalAssessment(4);
        assertEquals(2, mastery.profile(actor.id()).size());
        var first = mastery.profile(actor.id()).stream()
                .filter(m -> m.getLesson().getId().equals(lesson.getId())).findFirst().orElseThrow();
        assertEquals(50, first.getMasteryScore());
        assertEquals(5, first.getDistinctQuestionCount());
        assertEquals(GapStatus.IN_REMEDIATION, mastery.gaps(actor.id()).stream()
                .filter(g -> g.getLesson().getId().equals(lesson.getId())).findFirst().orElseThrow().getStatus());
        assertEquals(0, mastery.profile(actor.id()).stream()
                .filter(m -> m.getLesson().getId().equals(other.getId())).findFirst().orElseThrow().getMasteryScore());
    }

    @Test void regressionReopensGapWithoutReversingCompletion() {
        addQuestions(5);
        submit(3, 5);
        var completed = submit(5, 5);
        assertEquals(GapStatus.RESOLVED, gap().getStatus());
        externalAssessment(3);
        assertEquals(70, record().getMasteryScore());
        assertEquals(GapStatus.IDENTIFIED, gap().getStatus());
        assertEquals(LearningStepStatus.COMPLETED, step.getStatus());
        assertEquals(LearningPathStatus.COMPLETED, path.getStatus());
        em.flush();
        em.clear();
        assertEquals(80, attempts.get(completed.getId(), actor).getPracticeResult().masteryScore());
    }

    @Test void concurrentSubmitOnlyRecordsOneAttempt() throws Exception {
        addQuestions(1);
        Long id = start().getId();
        TestTransaction.flagForCommit();
        TestTransaction.end();
        CyclicBarrier barrier = new CyclicBarrier(2);
        Callable<Integer> submitter = () -> {
            barrier.await(10, java.util.concurrent.TimeUnit.SECONDS);
            try {
                attempts.submit(id, actor);
                return 200;
            } catch (ResponseStatusException error) {
                return error.getStatusCode().value();
            }
        };
        try (var executor = Executors.newFixedThreadPool(2)) {
            var a = executor.submit(submitter);
            var b = executor.submit(submitter);
            assertEquals(java.util.Set.of(200, 409), java.util.Set.of(a.get(), b.get()));
        }
        assertEquals(1, mastery.history(record().getId()).size());
        assertEquals(1, record().getEvidenceCount());
        assertEquals(0, record().getDistinctQuestionCount());
    }
    private UserSummary teacher() {
        Teacher teacher = new Teacher();
        teacher.setFullName("Test teacher");
        teacher.setEmail(java.util.UUID.randomUUID() + "@example.invalid");
        teacher.setPassword("test");
        em.persist(teacher);
        Classroom classroom = new Classroom("2A", "2026", teacher);
        em.persist(classroom);
        student.setClassroom(classroom);
        path.setClassroom(classroom);
        lesson.getTopic().getSubject().setOwner(teacher);
        return UserSummary.from(teacher);
    }

    private QuestionRequest question(String text) {
        return new QuestionRequest(text, Difficulty.EASY, 1.0, lesson.getId(), "SHORT_ANSWER",
                false, false, "yes", null, null, null);
    }

    @Test void teacherCanSupplementAndReviewWithoutChangingDraft() {
        var teacher = teacher();
        Question pending = exercises.createGenerated(step.getId(), question("AI"), teacher);
        assertEquals(ApprovalStatus.PENDING, pending.getApprovalStatus());
        assertTrue(exercises.forStep(step.getId(), actor).isEmpty());
        for (int i = 0; i < 4; i++) exercises.createManual(step.getId(), question("Manual " + i), teacher);
        var draft = start();
        exercises.review(pending.getId(), ApprovalStatus.APPROVED, teacher);
        assertEquals(4, attempts.assignedQuestions(draft.getId(), actor).size());
        submit(4, 4);
        assertEquals(5, attempts.questionsForAttempt(start()).size());
        submit(5, 5);
        assertEquals(LearningPathStatus.COMPLETED, path.getStatus());
    }

    @Test void studentCannotApprove() {
        var pending = exercises.createGenerated(step.getId(), question("AI"), teacher());
        assertThrows(ResponseStatusException.class,
                () -> exercises.review(pending.getId(), ApprovalStatus.APPROVED, actor));
        assertEquals(ApprovalStatus.PENDING, pending.getApprovalStatus());
    }

    @Test void questionVersionIsPreserved() {
        var teacher = teacher();
        var original = exercises.createManual(step.getId(), question("Original"), teacher);
        var draft = start();
        var changed = assessments.updateQuestion(original.getId(), question("Edited"), teacher);
        assertNotEquals(original.getId(), changed.getId());
        assessments.deleteQuestion(changed.getId(), teacher);
        em.flush();
        em.clear();
        assertEquals("Original", attempts.assignedQuestions(draft.getId(), actor).getFirst().getContent());
        attempts.saveAnswer(draft.getId(), new AnswerRequest(original.getId(), null, null, "yes"), actor);
        em.flush();
        em.clear();
        assertEquals(100, attempts.submit(draft.getId(), actor).getPracticeResult().attemptScore());
    }

    @Test void teacherCannotDuplicateApprovedContent() {
        var teacher = teacher();
        exercises.createManual(step.getId(), question("1 + 1"), teacher);
        assertThrows(ResponseStatusException.class,
                () -> exercises.createManual(step.getId(), question(" 1   + 1 "), teacher));
    }
    @Test void verifiedLegacyZeroReclassifiedOnRead() {
        addQuestions(5);
        var attempt = submit(0, 5);
        record().setMasteryLevel(MasteryLevel.NOT_STARTED);
        attempt.getAssignedQuestions().clear();
        em.flush();
        em.clear();
        assertEquals(MasteryLevel.BEGINNING, record().getMasteryLevel());
        assertEquals(5, record().getDistinctQuestionCount());
        assertEquals(1, record().getEvidenceCount());
    }

    @Test void anotherStudentCannotSubmit() {
        addQuestions(1);
        var draft = start();
        var other = new Student();
        other.setFullName("Other");
        other.setEmail("other@example.invalid");
        other.setPassword("test");
        em.persist(other);
        var error = assertThrows(ResponseStatusException.class,
                () -> attempts.submit(draft.getId(), UserSummary.from(other)));
        assertEquals(403, error.getStatusCode().value());
        assertEquals(AttemptStatus.IN_PROGRESS, draft.getStatus());
    }
}
