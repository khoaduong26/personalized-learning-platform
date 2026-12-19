package com.tlcn.backend.mastery.controller;

import com.tlcn.backend.mastery.entity.*;
import com.tlcn.backend.mastery.service.MasteryService;
import com.tlcn.backend.assessment.entity.*;
import com.tlcn.backend.assessment.service.AssessmentReviewPolicy;
import com.tlcn.backend.user.dto.UserSummary;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/students/{studentId}/mastery")
public class MasteryController {
    public record MasteryView(Long id, Long lessonId, String lessonName, Double score, String level, Double confidence,
            Instant updatedAt, long evidenceCount, long distinctQuestionCount, boolean sufficientEvidence) {
        static MasteryView from(KnowledgeMastery m) {
            return new MasteryView(m.getId(), m.getLesson().getId(), m.getLesson().getName(),
                    m.getMasteryLevel() == MasteryLevel.NOT_STARTED ? null : m.getMasteryScore(),
                    m.getMasteryLevel().name(),
                    m.getConfidenceScore(), m.getLastUpdated(), m.getEvidenceCount(), m.getDistinctQuestionCount(),
                    m.isSufficientEvidence());
        }
    }

    public record ErrorView(Long id, Long lessonId, String lessonName, String errorType, String description,
            Long attemptId, String assessmentTitle, Instant submittedAt, Long questionId, String questionContent,
            String questionKind, List<String> studentAnswers, List<String> correctAnswers, double awardedScore,
            double score, String explanation, Instant createdAt) {
        static ErrorView from(StudentError e, boolean reveal) {
            StudentAnswer answer = e.getAnswer() == null ? null
                    : (StudentAnswer) org.hibernate.Hibernate.unproxy(e.getAnswer());
            if (answer == null) {
                return new ErrorView(e.getId(), e.getLesson().getId(), e.getLesson().getName(), e.getErrorType(),
                        e.getDescription(), null, null, null, null, null, null, List.of(), List.of(), 0, 0, null,
                        e.getCreatedAt());
            }
            Question question = (Question) org.hibernate.Hibernate.unproxy(answer.getQuestion());
            List<String> studentAnswers = new java.util.ArrayList<>();
            List<String> correctAnswers = new java.util.ArrayList<>();
            String kind;
            if (question instanceof MultipleChoiceQuestion multipleChoice) {
                kind = "MULTIPLE_CHOICE";
                multipleChoice.getOptions().stream().filter(Option::isCorrect)
                        .sorted(java.util.Comparator.comparing(Option::getDisplayOrder))
                        .map(Option::getName).forEach(correctAnswers::add);
                if (answer instanceof MultipleChoiceAnswer selected)
                    selected.getSelectedOptions().stream()
                            .sorted(java.util.Comparator.comparing(Option::getDisplayOrder))
                            .map(Option::getName).forEach(studentAnswers::add);
            } else if (question instanceof FillBlankQuestion fillBlank) {
                kind = "FILL_BLANK";
                fillBlank.getBlanks().stream().sorted(java.util.Comparator.comparing(Blank::getPosition))
                        .map(Blank::getCorrectAnswer).forEach(correctAnswers::add);
                if (answer instanceof FillBlankAnswer filled)
                    filled.getAnswers().stream()
                            .sorted(java.util.Comparator.comparing(item -> item.getBlank().getPosition()))
                            .map(StudentBlankAnswer::getContent).forEach(studentAnswers::add);
            } else if (question instanceof ShortAnswerQuestion shortQuestion) {
                kind = "SHORT_ANSWER";
                correctAnswers.add(shortQuestion.getCorrectAnswer());
                if (answer instanceof ShortAnswerAnswer shortAnswer)
                    studentAnswers.add(shortAnswer.getContent());
            } else {
                kind = "UNKNOWN";
            }

            AssessmentAttempt attempt = answer.getAttempt();
            String title = null;
            if (attempt != null && attempt.getAssessment() != null)
                title = attempt.getAssessment().getTitle();
            else if (attempt != null && attempt.getLearningStep() != null)
                title = "Bài tập · " + attempt.getLearningStep().getLesson().getName();
            return new ErrorView(e.getId(), e.getLesson().getId(), e.getLesson().getName(), e.getErrorType(),
                    e.getDescription(), attempt == null ? null : attempt.getId(), title,
                    attempt == null ? answer.getSubmittedAt() : attempt.getSubmittedAt(), question.getId(),
                    question.getContent(), kind, studentAnswers, reveal ? correctAnswers : List.of(), answer.score(), question.getScore(),
                    reveal ? question.getExplanation() : null, e.getCreatedAt());
        }
    }

    public record GapView(Long id, Long lessonId, String lessonName, String priority, String rootCause, String status,
            Instant identifiedAt) {
        static GapView from(KnowledgeGap g) {
            return new GapView(g.getId(), g.getLesson().getId(), g.getLesson().getName(), g.getPriority().name(), g.getRootCause(),
                    g.getStatus().name(), g.getIdentifiedAt());
        }
    }

    private final MasteryService service;
    private final AssessmentReviewPolicy reviewPolicy;

    public MasteryController(MasteryService service, AssessmentReviewPolicy reviewPolicy) {
        this.service = service;
        this.reviewPolicy = reviewPolicy;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<MasteryView> profile(@PathVariable Long studentId, @RequestParam(required = false) Long classroomId,
            @AuthenticationPrincipal UserSummary actor) {
        service.requireCanView(studentId, actor);
        if (classroomId != null) service.requireCanViewClassroom(studentId, classroomId, actor);
        return service.profile(studentId, actor).stream()
                .filter(record -> classroomId == null || (record.getClassroom() != null && classroomId.equals(record.getClassroom().getId())))
                .map(MasteryView::from).toList();
    }

    @GetMapping("/errors")
    @Transactional(readOnly = true)
    public List<ErrorView> errors(@PathVariable Long studentId, @RequestParam(required = false) Long classroomId,
            @AuthenticationPrincipal UserSummary actor) {
        service.requireCanView(studentId, actor);
        if (classroomId != null) service.requireCanViewClassroom(studentId, classroomId, actor);
        return service.errors(studentId, actor).stream()
                .filter(error -> classroomId == null || (error.getAnswer() != null && error.getAnswer().getAttempt() != null
                        && error.getAnswer().getAttempt().getClassroom() != null
                        && classroomId.equals(error.getAnswer().getAttempt().getClassroom().getId())))
                .map(error -> ErrorView.from(error,
                error.getAnswer() != null && reviewPolicy.mayReveal(error.getAnswer().getAttempt(), actor))).toList();
    }

    @GetMapping("/gaps")
    @Transactional(readOnly = true)
    public List<GapView> gaps(@PathVariable Long studentId, @RequestParam(required = false) Long classroomId,
            @AuthenticationPrincipal UserSummary actor) {
        service.requireCanView(studentId, actor);
        if (classroomId != null) service.requireCanViewClassroom(studentId, classroomId, actor);
        return service.gaps(studentId, actor).stream()
                .filter(gap -> classroomId == null || (gap.getClassroom() != null && classroomId.equals(gap.getClassroom().getId())))
                .map(GapView::from).toList();
    }

}
