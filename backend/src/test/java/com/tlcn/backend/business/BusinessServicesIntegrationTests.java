package com.tlcn.backend.business;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.tlcn.backend.academic.dto.*;
import com.tlcn.backend.academic.entity.*;
import com.tlcn.backend.academic.service.*;
import com.tlcn.backend.assessment.dto.*;
import com.tlcn.backend.assessment.entity.*;
import com.tlcn.backend.assessment.controller.AssessmentController;
import com.tlcn.backend.assessment.controller.AttemptController;
import com.tlcn.backend.assessment.service.AssessmentService;
import com.tlcn.backend.assessment.service.AssessmentReviewPolicy;
import com.tlcn.backend.assessment.service.AttemptService;
import com.tlcn.backend.classroom.dto.ClassroomRequest;
import com.tlcn.backend.classroom.dto.StudentUpdateRequest;
import com.tlcn.backend.classroom.entity.Classroom;
import com.tlcn.backend.classroom.service.ClassroomConflictException;
import com.tlcn.backend.classroom.service.ClassroomNotFoundException;
import com.tlcn.backend.classroom.service.ClassroomService;
import com.tlcn.backend.config.AcademicRedisCache;
import com.tlcn.backend.config.RedisAiRateLimiter;
import com.tlcn.backend.exercise.generation.ExerciseQuestionGenerator;
import com.tlcn.backend.exercise.service.ExerciseService;
import com.tlcn.backend.learningpath.entity.*;
import com.tlcn.backend.learningpath.generation.LearningPathOrderer;
import com.tlcn.backend.learningpath.service.LearningPathService;
import com.tlcn.backend.mastery.entity.*;
import com.tlcn.backend.user.dto.UserSummary;
import com.tlcn.backend.user.entity.*;
import jakarta.persistence.EntityManager;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class BusinessServicesIntegrationTests {
    @Autowired EntityManager em;
    @Autowired SubjectService subjects;
    @Autowired TopicService topics;
    @Autowired LessonService lessons;
    @Autowired ClassroomService classrooms;
    @Autowired AssessmentService assessments;
    @Autowired AttemptService attempts;
    @Autowired AssessmentReviewPolicy reviewPolicy;
    @Autowired LearningPathService paths;
    @Autowired ExerciseService exercises;
    @MockitoBean AcademicRedisCache cache;
    @MockitoBean LearningPathOrderer orderer;
    @MockitoBean ExerciseQuestionGenerator generator;
    @MockitoBean RedisAiRateLimiter rateLimiter;

    Teacher teacher;
    Teacher otherTeacher;
    Student student;
    Classroom classroom;
    Subject subject;
    Subject shared;
    Topic topic;
    Lesson lesson;
    UserSummary staff;
    UserSummary other;
    UserSummary learner;
    UserSummary admin;

    @BeforeEach
    @SuppressWarnings({"rawtypes", "unchecked"})
    void setUp() {
        doAnswer(i -> ((Supplier<?>) i.getArgument(2)).get())
                .when(cache).get(anyString(), any(Class.class), any());
        doAnswer(i -> ((Supplier<?>) i.getArgument(2)).get())
                .when(cache).getList(anyString(), any(Class.class), any());
        when(orderer.order(anyList())).thenAnswer(i -> {
            List<?> candidates = i.getArgument(0);
            return IntStream.range(0, candidates.size()).boxed().toList();
        });
        teacher = persistUser(new Teacher(), "Teacher");
        otherTeacher = persistUser(new Teacher(), "Other");
        student = persistUser(new Student(), "Student");
        User adminUser = persistUser(User.withRole(Role.ADMIN), "Admin");
        staff = UserSummary.from(teacher);
        other = UserSummary.from(otherTeacher);
        learner = UserSummary.from(student);
        admin = UserSummary.from(adminUser);
        classroom = new Classroom("Class A", "2026-2027", teacher);
        em.persist(classroom);
        student.setClassroom(classroom);
        em.flush();
        subject = new Subject("Math private", teacher);
        shared = new Subject("Math shared");
        em.persist(subject);
        em.persist(shared);
        topic = new Topic("Addition", subject);
        em.persist(topic);
        lesson = new Lesson("Add numbers", "Practice", topic);
        em.persist(lesson);
        em.flush();
        // Reload inverse associations after assigning the student's primary classroom.
        em.clear();
        teacher = em.find(Teacher.class, teacher.getId());
        otherTeacher = em.find(Teacher.class, otherTeacher.getId());
        student = em.find(Student.class, student.getId());
        classroom = em.find(Classroom.class, classroom.getId());
        subject = em.find(Subject.class, subject.getId());
        shared = em.find(Subject.class, shared.getId());
        topic = em.find(Topic.class, topic.getId());
        lesson = em.find(Lesson.class, lesson.getId());
    }

    private <T extends User> T persistUser(T user, String name) {
        user.setFullName(name);
        user.setEmail(UUID.randomUUID() + "@example.invalid");
        user.setPassword("test-only");
        em.persist(user);
        return user;
    }

    private QuestionRequest shortQuestion(Long lessonId, String content) {
        return new QuestionRequest(content, Difficulty.EASY, 2.0, lessonId, "SHORT_ANSWER",
                false, false, "yes", null, null, "Explanation");
    }

    private QuestionRequest choiceQuestion(Long lessonId) {
        return new QuestionRequest("Choose", Difficulty.EASY, 2.0, lessonId, "MULTIPLE_CHOICE",
                false, false, null, List.of(new QuestionRequest.OptionInput("A", true, 0),
                        new QuestionRequest.OptionInput("B", false, 1)), null, null);
    }

    private QuestionRequest blankQuestion(Long lessonId) {
        return new QuestionRequest("Fill", Difficulty.EASY, 2.0, lessonId, "FILL_BLANK",
                false, false, null, null, List.of(new QuestionRequest.BlankInput("yes", 0)), null);
    }

    private void gap(Lesson value, GapPriority priority) {
        KnowledgeGap gap = new KnowledgeGap();
        gap.setStudent(student);
        gap.setClassroom(classroom);
        gap.setLesson(value);
        gap.setPriority(priority);
        em.persist(gap);
        em.flush();
    }

    private void status(int expected, Runnable action) {
        assertEquals(expected, assertThrows(ResponseStatusException.class, action::run)
                .getStatusCode().value());
    }

    @Test
    void curriculumCrudAndVisibility() {
        var created = subjects.create(new SubjectRequest("  Geometry  "), staff);
        assertEquals("Geometry", created.name());
        assertFalse(created.shared());
        var createdTopic = topics.create(new TopicRequest("Shapes", created.id()), staff);
        var createdLesson = lessons.create(new LessonRequest("Triangles", "  description  ", " content ",
                List.of(new LessonImageRequest("https://res.cloudinary.com/demo/image/upload/test.png",
                        "triangle", "caption", "before_content", "center", "small")), createdTopic.id()), staff);
        assertEquals("description", createdLesson.description());
        assertEquals("CENTER", createdLesson.images().getFirst().alignment());
        assertEquals(created.id(), lessons.get(createdLesson.id(), staff).subjectId());
        assertEquals(1, lessons.byTopic(createdTopic.id(), staff).size());
        assertEquals(1, topics.bySubject(created.id(), staff).size());
        assertTrue(subjects.findAll(staff).stream().anyMatch(s -> s.id().equals(created.id())));

        assertEquals("Geometry 2", subjects.update(created.id(), new SubjectRequest("Geometry 2"), staff).name());
        assertEquals("Shapes 2", topics.update(createdTopic.id(), new TopicRequest("Shapes 2", created.id()), staff).name());
        assertEquals("Triangles 2", lessons.update(createdLesson.id(), new LessonRequest(
                "Triangles 2", null, null, List.of(), createdTopic.id()), staff).name());
        assertThrows(AcademicNotFoundException.class, () -> subjects.get(created.id(), other));
        assertThrows(AcademicConflictException.class, () -> subjects.create(new SubjectRequest("Geometry 2"), staff));
        assertThrows(AcademicNotFoundException.class, () -> lessons.get(createdLesson.id(), learner));

        subjects.assignClassrooms(created.id(), List.of(classroom.getId()), staff);
        assertTrue(subjects.assignedProgramsByStudentClassroom(learner).getFirst().programs().stream()
                .anyMatch(s -> s.id().equals(created.id())));
        assertEquals(createdLesson.id(), lessons.get(createdLesson.id(), learner).id());
        subjects.delete(created.id(), staff);
        em.flush();
        assertThrows(AcademicNotFoundException.class, () -> subjects.get(created.id(), staff));
    }

    @Test
    void sharedCurriculumCopyPreservesQuestionKindsAndIsPrivate() {
        Topic sharedTopic = new Topic("Shared topic", shared);
        em.persist(sharedTopic);
        Lesson sharedLesson = new Lesson("Shared lesson", "description", sharedTopic);
        em.persist(sharedLesson);
        em.flush();
        assessments.createQuestion(shortQuestion(sharedLesson.getId(), "Short"), admin);
        assessments.createQuestion(choiceQuestion(sharedLesson.getId()), admin);
        assessments.createQuestion(blankQuestion(sharedLesson.getId()), admin);
        var copy = subjects.copy(shared.getId(), staff);
        assertFalse(copy.shared());
        var copiedTopic = topics.bySubject(copy.id(), staff).getFirst();
        var copiedLesson = lessons.byTopic(copiedTopic.id(), staff).getFirst();
        assertEquals(3, assessments.questionsForLesson(copiedLesson.id(), staff).size());
        assertEquals(teacher.getId(), copy.ownerId());
        assertThrows(AcademicConflictException.class, () -> subjects.copy(shared.getId(), staff));
        assertThrows(AcademicConflictException.class, () -> subjects.update(shared.getId(), new SubjectRequest("Edit"), staff));
        assertThrows(AcademicNotFoundException.class, () -> subjects.get(copy.id(), other));
    }

    @Test
    void classroomMembershipAndAssignmentsRespectOwnership() {
        var created = classrooms.create(new ClassroomRequest(" Class B ", "2026-2027", null,
                List.of(subject.getId())), staff);
        assertEquals("Class B", created.name());
        assertEquals(List.of(subject.getId()), created.subjectIds());
        assertEquals("Class B2", classrooms.update(created.id(), new ClassroomRequest(
                "Class B2", "2027-2028", null, null), staff).name());
        assertTrue(classrooms.list(staff).stream().anyMatch(c -> c.id().equals(created.id())));
        assertEquals(student.getId(), classrooms.enroll(created.id(), student.getId(), staff).id());
        assertEquals(1, classrooms.students(created.id(), "student", staff).size());
        assertEquals(student.getId(), classrooms.getStudent(student.getId(), staff).id());
        assertEquals(student.getId(), classrooms.findCandidate(student.getEmail(), staff).getFirst().id());
        assertThrows(ClassroomConflictException.class, () -> classrooms.enroll(created.id(), student.getId(), staff));
        assertThrows(ClassroomNotFoundException.class, () -> classrooms.get(created.id(), other));
        status(403, () -> classrooms.updateStudent(student.getId(), new StudentUpdateRequest("New", null, null), staff));
        assertEquals("New", classrooms.updateStudent(student.getId(), new StudentUpdateRequest(
                "New", "FEMALE", LocalDate.of(2016, 1, 1)), admin).fullName());
        classrooms.removeStudent(created.id(), student.getId(), staff);
        assertTrue(classrooms.students(created.id(), null, staff).isEmpty());
        classrooms.delete(created.id(), staff);
        assertThrows(ClassroomNotFoundException.class, () -> classrooms.get(created.id(), staff));
    }

    @Test
    void classroomValidationAndCurriculumAssignment() {
        status(400, () -> classrooms.create(new ClassroomRequest(" ", "2026-2027", null, null), staff));
        status(400, () -> classrooms.create(new ClassroomRequest("Bad year", "2026-2028", null, null), staff));
        status(400, () -> classrooms.create(new ClassroomRequest("Bad year", "2026", null, null), staff));
        status(400, () -> classrooms.create(new ClassroomRequest("Missing owner", "2026-2027", null, null), admin));
        assertThrows(ClassroomConflictException.class, () -> classrooms.update(classroom.getId(),
                new ClassroomRequest("Class A", "2026-2027", null, List.of(shared.getId())), staff));
        assertThrows(AcademicConflictException.class, () -> subjects.assignClassrooms(shared.getId(),
                List.of(classroom.getId()), staff));
        assertThrows(AcademicNotFoundException.class, () -> subjects.assignClassrooms(subject.getId(),
                List.of(Long.MAX_VALUE), staff));
        assertEquals(1, subjects.assignClassrooms(subject.getId(), List.of(classroom.getId()), staff).size());
        assertTrue(subjects.classroomAssignments(subject.getId(), staff).getFirst().assigned());
        subjects.assignClassrooms(subject.getId(), List.of(), staff);
        assertTrue(subjects.assignedProgramsByStudentClassroom(learner).getFirst().programs().isEmpty());
    }

    @Test
    void pathGenerationReusesVersionsAndChecksAccess() {
        gap(lesson, GapPriority.HIGH);
        Topic secondTopic = new Topic("Subtraction", subject);
        em.persist(secondTopic);
        Lesson second = new Lesson("Subtract", null, secondTopic);
        em.persist(second);
        gap(second, GapPriority.LOW);
        LearningPath first = paths.generate(student.getId(), classroom.getId(), staff);
        assertEquals(2, first.getSteps().size());
        assertEquals(lesson.getId(), first.getSteps().getFirst().getLesson().getId());
        assertEquals(LearningStepStatus.IN_PROGRESS, first.getSteps().getFirst().getStatus());
        assertEquals(LearningStepStatus.LOCKED, first.getSteps().getLast().getStatus());
        assertEquals(first.getId(), paths.generate(student.getId(), null, staff).getId());
        assertEquals(first.getId(), paths.get(student.getId(), first.getId(), learner).getId());
        assertEquals(1, paths.forStudent(student.getId(), classroom.getId(), staff).size());
        assertEquals(1, paths.classroomsForStudent(student.getId(), learner).size());
        assertEquals(first.getId(), paths.updateStepStatus(student.getId(), first.getId(),
                first.getSteps().getFirst().getId(), LearningStepStatus.IN_PROGRESS, learner).getId());
        status(409, () -> paths.updateStepStatus(student.getId(), first.getId(),
                first.getSteps().getFirst().getId(), LearningStepStatus.COMPLETED, learner));
        status(403, () -> paths.generate(student.getId(), classroom.getId(), learner));
        status(403, () -> paths.get(student.getId(), first.getId(), other));
    }

    @Test
    void pathGenerationFallsBackAndReplacesChangedSteps() {
        gap(lesson, GapPriority.MEDIUM);
        when(orderer.order(anyList())).thenThrow(new IllegalStateException("test provider unavailable"));
        LearningPath first = paths.generate(student.getId(), classroom.getId(), staff);
        assertEquals(1, first.getSteps().size());
        Topic nextTopic = new Topic("Other topic", subject);
        em.persist(nextTopic);
        Lesson next = new Lesson("Next", null, nextTopic);
        em.persist(next);
        gap(next, GapPriority.HIGH);
        doReturn(List.of(1, 1)).when(orderer).order(anyList());
        LearningPath replacement = paths.generate(student.getId(), classroom.getId(), staff);
        assertEquals(first.getVersion() + 1, replacement.getVersion());
        assertEquals(LearningPathStatus.ARCHIVED, first.getStatus());
        assertEquals(next.getId(), replacement.getSteps().getFirst().getLesson().getId());
        paths.delete(student.getId(), replacement.getId(), staff);
        assertEquals(LearningPathStatus.DELETED, replacement.getStatus());
    }

    @Test
    void questionBankSupportsAllKindsAndVersioning() {
        Question shortQ = assessments.createQuestion(shortQuestion(lesson.getId(), "Short"), staff);
        Question choice = assessments.createQuestion(choiceQuestion(lesson.getId()), staff);
        Question fill = assessments.createQuestion(blankQuestion(lesson.getId()), staff);
        assertInstanceOf(ShortAnswerQuestion.class, shortQ);
        assertInstanceOf(MultipleChoiceQuestion.class, choice);
        assertInstanceOf(FillBlankQuestion.class, fill);
        assertEquals(3, assessments.questionsForLesson(lesson.getId(), staff).size());
        assertNotNull(assessments.questionForEditing(choice.getId(), staff));
        Question edited = assessments.updateQuestion(shortQ.getId(), shortQuestion(lesson.getId(), "Edited"), staff);
        assertEquals("Edited", edited.getContent());
        var request = new AssessmentRequest("Assessment", AssessmentType.DIAGNOSTIC, 15, 2,
                List.of(edited.getId(), choice.getId(), fill.getId()), List.of(classroom.getId()));
        var saved = assessments.saveToBank(request, staff);
        assertEquals(1, saved.assignments().size());
        assertFalse(saved.master().isPublished());
        Assessment assigned = saved.assignments().getFirst();
        assessments.publish(assigned.getId(), staff);
        assertTrue(assessments.get(assigned.getId(), learner).isPublished());
        assertFalse(assessments.list(staff).isEmpty());
        assertFalse(assessments.classroomsForTeacher(staff).isEmpty());
        Question version = assessments.updateQuestion(edited.getId(), shortQuestion(lesson.getId(), "New version"), staff);
        assertNotEquals(edited.getId(), version.getId());
        assertEquals("Edited", edited.getContent());
        assessments.deleteQuestion(version.getId(), staff);
        assertFalse(version.isActive());
        assertThrows(ResponseStatusException.class, () -> assessments.createCopies(saved.master().getId(),
                List.of(classroom.getId()), staff));
        assessments.deleteFromBank(saved.master().getId(), staff);
        assertTrue(saved.master().isDeleted());
    }

    @Test
    void assessmentAttemptsGradeAllQuestionKinds() {
        Question shortQ = assessments.createQuestion(shortQuestion(lesson.getId(), "Short"), staff);
        MultipleChoiceQuestion choice = (MultipleChoiceQuestion) assessments.createQuestion(choiceQuestion(lesson.getId()), staff);
        Question fill = assessments.createQuestion(blankQuestion(lesson.getId()), staff);
        var saved = assessments.saveToBank(new AssessmentRequest("Assessment", AssessmentType.DIAGNOSTIC,
                20, 1, List.of(shortQ.getId(), choice.getId(), fill.getId()), List.of(classroom.getId())), staff);
        Assessment assigned = assessments.publish(saved.assignments().getFirst().getId(), staff);
        var attempt = attempts.start(assigned.getId(), learner);
        assertEquals(attempt.getId(), attempts.start(assigned.getId(), learner).getId());
        assertEquals(3, attempts.assignedQuestions(attempt.getId(), learner).size());
        Long correct = choice.getOptions().stream().filter(Option::isCorrect).findFirst().orElseThrow().getId();
        attempts.saveAnswer(attempt.getId(), new AnswerRequest(shortQ.getId(), null, null, "yes"), learner);
        attempts.saveAnswer(attempt.getId(), new AnswerRequest(choice.getId(), List.of(correct), null, null), learner);
        attempts.saveAnswer(attempt.getId(), new AnswerRequest(fill.getId(), null, List.of("yes"), null), learner);
        // Each HTTP request normally has its own persistence context.
        em.flush();
        em.clear();
        var result = attempts.submit(attempt.getId(), learner);
        em.flush();
        em.clear();
        assertEquals(6.0, attempts.get(result.getId(), staff).totalScore());
        assertEquals(1, assessments.attemptsForStudent(student.getId(), classroom.getId(), staff).size());
        assertEquals(result.getId(), attempts.get(result.getId(), staff).getId());
        status(409, () -> attempts.submit(attempt.getId(), learner));
    }

    @Test
    void exerciseGenerationReviewAndAccess() {
        gap(lesson, GapPriority.HIGH);
        LearningPath path = paths.generate(student.getId(), classroom.getId(), staff);
        Long step = path.getSteps().getFirst().getId();
        var request = shortQuestion(lesson.getId(), "Generated question");
        when(generator.generate(any())).thenReturn(new ExerciseQuestionGenerator.GeneratedExercise(
                request, "test-provider", false, null));
        var generated = exercises.generateForStep(step, staff).question();
        assertEquals(ApprovalStatus.PENDING, generated.getApprovalStatus());
        assertTrue(exercises.forStep(step, learner).isEmpty());
        assertEquals(1, exercises.pendingReview(staff).size());
        var updated = exercises.updateGenerated(generated.getId(), shortQuestion(lesson.getId(), "Edited question"), staff);
        assertEquals("Edited question", updated.getContent());
        exercises.review(updated.getId(), ApprovalStatus.APPROVED, staff);
        assertEquals(1, exercises.forStep(step, learner).size());
        exercises.createManual(step, choiceQuestion(lesson.getId()), staff);
        exercises.createGenerated(step, blankQuestion(lesson.getId()), staff);
        assertEquals(2, exercises.forStep(step, learner).size());
        status(403, () -> exercises.forStep(step, other));
        status(409, () -> exercises.review(updated.getId(), ApprovalStatus.REJECTED, staff));
    }

    @Test
    void assessmentViewsPreserveDraftsAndProtectAnswerKeys() {
        var assessmentController = new AssessmentController(assessments);
        var attemptController = new AttemptController(attempts, assessments, reviewPolicy);
        var shortQ = assessmentController.createQuestion(shortQuestion(lesson.getId(), "Short"), staff);
        var choice = assessmentController.createQuestion(choiceQuestion(lesson.getId()), staff);
        var fill = assessmentController.createQuestion(blankQuestion(lesson.getId()), staff);
        assertEquals(3, assessmentController.questions(lesson.getId(), staff).size());
        assertNotNull(assessmentController.questionForEditing(choice.id(), staff));
        var bank = assessmentController.createInBank(new AssessmentRequest("Assessment", AssessmentType.DIAGNOSTIC,
                20, 2, List.of(shortQ.id(), choice.id(), fill.id()), List.of(classroom.getId())), staff);
        Long assessmentId = bank.assignments().getFirst().id();
        assertEquals(3, assessmentController.get(assessmentId, staff).questions().size());
        assertTrue(assessmentController.publish(assessmentId, staff).published());
        assertFalse(assessmentController.list(staff).isEmpty());
        assertFalse(assessmentController.classrooms(staff).isEmpty());
        Long attemptId = attemptController.start(assessmentId, learner).id();
        assertEquals(3, attemptController.questions(attemptId, learner).size());
        status(409, () -> attemptController.result(attemptId, learner));
        status(403, () -> attemptController.draft(attemptId, staff));
        Long correctOption = choice.options().getFirst().id();
        attemptController.answer(attemptId, new AnswerRequest(shortQ.id(), null, null, "yes"), learner);
        attemptController.answer(attemptId, new AnswerRequest(choice.id(), List.of(correctOption), null, null), learner);
        attemptController.answer(attemptId, new AnswerRequest(fill.id(), null, List.of("yes"), null), learner);
        em.flush();
        em.clear();
        assertEquals(3, attemptController.draft(attemptId, learner).size());
        attemptController.submit(attemptId, learner);
        em.flush();
        em.clear();
        var studentResult = attemptController.result(attemptId, learner);
        assertFalse(studentResult.answersRevealed());
        assertTrue(studentResult.answers().stream().allMatch(a -> a.expected().isEmpty() && a.explanation() == null));
        var teacherResult = attemptController.result(attemptId, staff);
        assertTrue(teacherResult.answersRevealed());
        assertEquals(6.0, teacherResult.attempt().totalScore());
        assertTrue(teacherResult.answers().stream().allMatch(a -> a.correct() && !a.expected().isEmpty()));
        assertEquals(1, attemptController.byStudent(student.getId(), classroom.getId(), staff).size());
        assertEquals(attemptId, attemptController.get(attemptId, staff).id());
    }
}
