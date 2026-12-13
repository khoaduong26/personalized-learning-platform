package com.tlcn.backend.mastery.service.impl;

import com.tlcn.backend.assessment.entity.AssessmentAttempt;
import com.tlcn.backend.assessment.entity.FillBlankAnswer;
import com.tlcn.backend.assessment.entity.FillBlankQuestion;
import com.tlcn.backend.assessment.entity.MultipleChoiceAnswer;
import com.tlcn.backend.assessment.entity.MultipleChoiceQuestion;
import com.tlcn.backend.assessment.entity.Question;
import com.tlcn.backend.assessment.entity.ShortAnswerAnswer;
import com.tlcn.backend.assessment.entity.StudentAnswer;
import com.tlcn.backend.assessment.repository.StudentAnswerRepository;
import com.tlcn.backend.classroom.repository.ClassroomRepository;
import com.tlcn.backend.mastery.service.MasteryPolicy;
import com.tlcn.backend.assessment.entity.AttemptStatus;
import com.tlcn.backend.assessment.entity.PracticeResult;
import java.util.stream.Collectors;
import com.tlcn.backend.mastery.entity.GapStatus;
import com.tlcn.backend.mastery.entity.KnowledgeGap;
import com.tlcn.backend.mastery.entity.KnowledgeMastery;
import com.tlcn.backend.mastery.entity.MasteryHistory;
import com.tlcn.backend.mastery.entity.MasteryLevel;
import com.tlcn.backend.mastery.entity.StudentError;
import com.tlcn.backend.mastery.repository.KnowledgeGapRepository;
import com.tlcn.backend.mastery.repository.KnowledgeMasteryRepository;
import com.tlcn.backend.mastery.repository.MasteryHistoryRepository;
import com.tlcn.backend.mastery.repository.StudentErrorRepository;
import com.tlcn.backend.mastery.service.MasteryService;
import com.tlcn.backend.learningpath.entity.LearningPath;
import com.tlcn.backend.learningpath.entity.LearningPathStatus;
import com.tlcn.backend.learningpath.entity.LearningStep;
import com.tlcn.backend.learningpath.entity.LearningStepStatus;
import com.tlcn.backend.learningpath.repository.LearningStepRepository;
import com.tlcn.backend.user.dto.UserSummary;
import com.tlcn.backend.user.entity.Role;
import com.tlcn.backend.user.repository.StudentRepository;
import java.time.Instant;
import org.hibernate.Hibernate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;

@Service
public class MasteryServiceImpl implements MasteryService {
    private final KnowledgeMasteryRepository mastery;
    private final MasteryHistoryRepository history;
    private final StudentErrorRepository errors;
    private final KnowledgeGapRepository gaps;
    private final StudentAnswerRepository answers;
    private final StudentRepository students;
    private final ClassroomRepository classrooms;
    private final LearningStepRepository learningSteps;

    public MasteryServiceImpl(KnowledgeMasteryRepository mastery, MasteryHistoryRepository history,
            StudentErrorRepository errors, KnowledgeGapRepository gaps, StudentAnswerRepository answers,
            StudentRepository students, ClassroomRepository classrooms, LearningStepRepository learningSteps) {
        this.mastery = mastery;
        this.history = history;
        this.errors = errors;
        this.gaps = gaps;
        this.answers = answers;
        this.students = students;
        this.classrooms = classrooms;
        this.learningSteps = learningSteps;
    }

    @Transactional(readOnly = true)
    public List<KnowledgeMastery> profile(Long studentId) {
        List<KnowledgeMastery> records = mastery.findByStudentId(studentId);
        records.forEach(this::loadEvidence);
        records.forEach(record -> {
            record.getLesson().getId();
            record.getLesson().getName();
        });
        return records;
    }

    @Transactional(readOnly = true)
    public List<MasteryHistory> history(Long masteryId) {
        return history.findByMasteryIdOrderByRecordedAtAsc(masteryId);
    }

    @Transactional(readOnly = true)
    public List<StudentError> errors(Long studentId) {
        List<StudentError> records = errors.findByStudentIdOrderByCreatedAtDesc(studentId);
        records.forEach(record -> {
            record.getLesson().getId();
            record.getLesson().getName();
            StudentAnswer answer = record.getAnswer();
            if (answer == null)
                return;
            answer = (StudentAnswer) Hibernate.unproxy(answer);
            record.setAnswer(answer);
            Question question = (Question) Hibernate.unproxy(answer.getQuestion());
            answer.setQuestion(question);
            question.getContent();
            question.getScore();
            question.getExplanation();
            if (question instanceof MultipleChoiceQuestion multipleChoice)
                multipleChoice.getOptions().forEach(option -> option.getName());
            if (question instanceof FillBlankQuestion fillBlank)
                fillBlank.getBlanks().forEach(blank -> blank.getCorrectAnswer());
            if (answer instanceof MultipleChoiceAnswer selected)
                selected.getSelectedOptions().forEach(option -> option.getName());
            if (answer instanceof FillBlankAnswer filled)
                filled.getAnswers().forEach(item -> {
                    item.getContent();
                    item.getBlank().getPosition();
                });
            if (answer instanceof ShortAnswerAnswer shortAnswer)
                shortAnswer.getContent();
            AssessmentAttempt attempt = answer.getAttempt();
            if (attempt != null) {
                attempt.getId();
                if (attempt.getAssessment() != null)
                    attempt.getAssessment().getTitle();
                if (attempt.getLearningStep() != null)
                    attempt.getLearningStep().getLesson().getName();
            }
        });
        return records;
    }

    @Transactional(readOnly = true)
    public List<KnowledgeGap> gaps(Long studentId) {
        List<KnowledgeGap> records = gaps.findByStudentId(studentId);
        records.forEach(record -> {
            record.getLesson().getId();
            record.getLesson().getName();
        });
        return records;
    }

    @Transactional
    public KnowledgeMastery save(KnowledgeMastery value) {
        return mastery.save(value);
    }

    @Transactional
    public StudentError save(StudentError value) {
        return errors.save(value);
    }

    @Transactional
    public KnowledgeGap save(KnowledgeGap value) {
        return gaps.save(value);
    }

    @Transactional
    public void analyze(AssessmentAttempt attempt) {
        if (attempt.getStatus() != AttemptStatus.SUBMITTED || attempt.getAssignedQuestions().isEmpty()
                || (attempt.getAssessment() == null) == (attempt.getLearningStep() == null)) return;
        Long studentId = attempt.getStudent().getId();
        LearningStep step = attempt.getLearningStep();
        if (step != null && (step.getStatus() != LearningStepStatus.IN_PROGRESS
                || step.getPath().getStatus() != LearningPathStatus.ACTIVE
                || !step.getPath().getStudent().getId().equals(studentId))) return;
        var submitted = answers.findByAttemptId(attempt.getId()).stream()
                .collect(Collectors.toMap(answer -> answer.getQuestion().getId(), answer -> answer));
        var byLesson = attempt.getAssignedQuestions().stream().collect(Collectors.groupingBy(Question::getLesson));
        byLesson.forEach((lesson, lessonQuestions) -> {
            String triggerSource = step == null ? "ASSESSMENT_" + attempt.getId()
                    : "LEARNING_STEP_" + step.getId() + "_ATTEMPT_" + attempt.getId();
            var lessonAnswers = lessonQuestions.stream().map(q -> submitted.get(q.getId()))
                    .filter(java.util.Objects::nonNull).toList();
            long correct = lessonAnswers.stream().filter(StudentAnswer::isCorrect).count();
            double attemptScore = MasteryPolicy.score(correct, lessonQuestions.size());
            KnowledgeMastery record = mastery.findByStudentIdAndLessonId(studentId, lesson.getId())
                    .orElseGet(() -> {
                        KnowledgeMastery created = new KnowledgeMastery();
                        created.setStudent(attempt.getStudent());
                        created.setLesson(lesson);
                        return created;
                    });
            if (record.getId() != null && history.existsByMasteryIdAndTriggerSource(record.getId(), triggerSource))
                return;
            boolean existed = record.getId() != null;
            double oldScore = record.getMasteryScore();
            double newScore = MasteryPolicy.update(existed ? oldScore : null, attemptScore);
            record.setMasteryScore(newScore);
            record.setMasteryLevel(MasteryPolicy.level(newScore));
            long previousEvidence = existed ? history.countByMasteryId(record.getId()) : 0;
            record.setConfidenceScore(Math.min(1.0, (previousEvidence + 1) / 5.0));
            record.setLastUpdated(Instant.now());
            record = mastery.save(record);

            MasteryHistory change = new MasteryHistory();
            change.setMastery(record);
            change.setOldScore(existed ? oldScore : null);
            change.setNewScore(newScore);
            change.setTriggerSource(triggerSource);
            history.save(change);

            loadEvidence(record);
            for (StudentAnswer answer : lessonAnswers) {
                if (!answer.isCorrect() && !errors.existsByAnswerId(answer.getId())) {
                    StudentError error = new StudentError();
                    error.setStudent(attempt.getStudent());
                    error.setLesson(lesson);
                    error.setAnswer(answer);
                    error.setErrorType("Câu trả lời chưa chính xác");
                    error.setDescription(
                            "Câu trả lời chưa đạt đáp án chuẩn. Cần giáo viên xem lại cách làm để xác định nguyên nhân cụ thể.");
                    errors.save(error);
                }
            }

            GapStatus gap = updateGap(record);
            if (step != null && step.getLesson().getId().equals(lesson.getId()))
                updatePathProgress(attempt, attemptScore, record, gap);
        });
    }

    private boolean answered(StudentAnswer answer) {
        answer = (StudentAnswer) Hibernate.unproxy(answer);
        if (answer instanceof MultipleChoiceAnswer choice) return !choice.getSelectedOptions().isEmpty();
        if (answer instanceof FillBlankAnswer fill)
            return fill.getAnswers().stream().anyMatch(item -> item.getContent() != null && !item.getContent().isBlank());
        return answer instanceof ShortAnswerAnswer shortAnswer && shortAnswer.getContent() != null
                && !shortAnswer.getContent().isBlank();
    }

    private void loadEvidence(KnowledgeMastery record) {
        List<Long> ids = history.verifiedAttemptIds(record.getId());
        long distinct = ids.isEmpty() ? 0 : answers
                .findByAttemptIdInAndQuestionLessonIdAndAwardedScoreIsNotNull(ids, record.getLesson().getId())
                .stream().filter(this::answered).map(answer -> answer.getQuestion().getId()).distinct().count();
        record.setEvidence(ids.size(), distinct);
        if (!ids.isEmpty() && record.getMasteryLevel() == MasteryLevel.NOT_STARTED)
            record.setMasteryLevel(MasteryPolicy.level(record.getMasteryScore()));
    }

    private GapStatus updateGap(KnowledgeMastery record) {
        Long studentId = record.getStudent().getId();
        Long lessonId = record.getLesson().getId();
        double score = record.getMasteryScore();
        KnowledgeGap gap = gaps.findByStudentIdAndLessonId(studentId, lessonId).orElse(null);
        if (score < MasteryPolicy.GAP_THRESHOLD) {
            if (gap == null) gap = new KnowledgeGap();
            gap.setStudent(record.getStudent());
            gap.setLesson(record.getLesson());
            gap.setPriority(MasteryPolicy.priority(score));
            boolean active = learningSteps.existsByPathStudentIdAndLessonIdAndPathStatusAndStatusNot(
                    studentId, lessonId, LearningPathStatus.ACTIVE, LearningStepStatus.COMPLETED);
            gap.setStatus(active ? GapStatus.IN_REMEDIATION : GapStatus.IDENTIFIED);
            gap.setRootCause("Điểm thành thạo dưới " + MasteryPolicy.GAP_THRESHOLD + "/100."
                    + (record.isSufficientEvidence() ? "" : " Cần thêm bằng chứng."));
            gaps.save(gap);
        } else if (gap != null && gap.getStatus() != GapStatus.RESOLVED) {
            if (record.isSufficientEvidence()) {
                gap.setStatus(GapStatus.RESOLVED);
                gap.setRootCause("Đã đạt ngưỡng thành thạo và đủ bằng chứng.");
            } else {
                gap.setRootCause("Đã đạt ngưỡng điểm. Cần thêm bài đánh giá để xác nhận.");
            }
        }
        return gap == null ? null : gap.getStatus();
    }

    private void updatePathProgress(AssessmentAttempt attempt, double score, KnowledgeMastery record, GapStatus gap) {
        LearningStep step = attempt.getLearningStep();
        LearningPath path = step.getPath();
        var blockers = MasteryPolicy.blockers(score, step.getTargetScore(), record.getMasteryScore(),
                record.isSufficientEvidence(), gap);
        List<LearningStep> ordered = learningSteps.findByPathIdOrderByStepOrderAsc(path.getId());
        var pending = ordered.stream().filter(item -> item.getStatus() != LearningStepStatus.COMPLETED).toList();
        if (pending.isEmpty() || !pending.getFirst().getId().equals(step.getId())) blockers.add("EARLIER_STEP");
        if (blockers.isEmpty()) {
            step.setStatus(LearningStepStatus.COMPLETED);
            if (pending.size() == 1) path.setStatus(LearningPathStatus.COMPLETED);
            else if (pending.get(1).getStatus() == LearningStepStatus.LOCKED)
                pending.get(1).setStatus(LearningStepStatus.IN_PROGRESS);
            path.setVersion(path.getVersion() + 1);
            path.setUpdatedAt(Instant.now());
        }
        attempt.setPracticeResult(new PracticeResult(score, record.getMasteryScore(), record.getMasteryLevel().name(),
                record.getEvidenceCount(), record.getDistinctQuestionCount(), record.isSufficientEvidence(),
                gap == null ? null : gap.name(), step.getStatus().name(), MasteryPolicy.target(step.getTargetScore()),
                String.join(",", blockers)));
    }

    @Transactional(readOnly = true)
    public void requireCanView(Long studentId, UserSummary actor) {
        if (actor == null)
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        if (actor.role() == Role.ADMIN)
            return;
        students.findById(studentId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (actor.role() == Role.STUDENT && actor.id().equals(studentId))
            return;
        if (actor.role() == Role.TEACHER && students.hasClassroomOwnedBy(studentId, actor.id()))
            return;
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không có quyền xem hồ sơ năng lực này.");
    }

    @Transactional(readOnly = true)
    public void requireCanViewMastery(Long masteryId, UserSummary actor) {
        KnowledgeMastery record = mastery.findById(masteryId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        requireCanView(record.getStudent().getId(), actor);
    }

    @Transactional(readOnly = true)
    public List<KnowledgeMastery> classroomDashboard(Long classroomId, UserSummary actor) {
        if (actor == null)
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        var classroom = classrooms.findById(classroomId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (actor.role() != Role.ADMIN && (actor.role() != Role.TEACHER
                || !classroom.getTeacher().getId().equals(actor.id())))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không có quyền xem lớp học này.");
        List<KnowledgeMastery> records = mastery.findByStudentClassroomId(classroomId).stream()
                .filter(record -> {
                    if (record.getMasteryLevel() == MasteryLevel.NOT_STARTED) loadEvidence(record);
                    return record.getMasteryLevel() != MasteryLevel.NOT_STARTED;
                }).toList();
        records.forEach(record -> {
            record.getLesson().getId();
            record.getLesson().getName();
        });
        return records;
    }
}
