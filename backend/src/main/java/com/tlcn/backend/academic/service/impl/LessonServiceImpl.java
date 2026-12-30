package com.tlcn.backend.academic.service.impl;

import com.tlcn.backend.academic.dto.LessonRequest;
import com.tlcn.backend.academic.dto.LessonResponse;
import com.tlcn.backend.academic.dto.LessonImageRequest;
import com.tlcn.backend.academic.entity.Lesson;
import com.tlcn.backend.academic.entity.LessonImage;
import com.tlcn.backend.academic.entity.Topic;
import com.tlcn.backend.academic.repository.LessonRepository;
import com.tlcn.backend.academic.repository.TopicRepository;
import com.tlcn.backend.assessment.repository.QuestionRepository;
import com.tlcn.backend.assessment.repository.AssessmentRepository;
import com.tlcn.backend.assessment.repository.AssessmentAttemptRepository;
import com.tlcn.backend.assessment.entity.Question;
import com.tlcn.backend.learningpath.repository.LearningStepRepository;
import com.tlcn.backend.learningpath.entity.LearningPathStatus;
import com.tlcn.backend.mastery.repository.KnowledgeGapRepository;
import com.tlcn.backend.mastery.repository.KnowledgeMasteryRepository;
import com.tlcn.backend.mastery.repository.StudentErrorRepository;
import com.tlcn.backend.academic.service.AcademicBadRequestException;
import com.tlcn.backend.academic.service.AcademicConflictException;
import com.tlcn.backend.academic.service.AcademicNotFoundException;
import com.tlcn.backend.academic.service.LessonService;
import com.tlcn.backend.academic.service.CurriculumAccessService;
import com.tlcn.backend.academic.service.ClassroomLearningAccess;
import com.tlcn.backend.academic.service.LessonImageStorage;
import com.tlcn.backend.academic.service.LessonActivityCodec;
import com.tlcn.backend.academic.service.LessonActivitySuggestionService;
import com.tlcn.backend.academic.dto.ActivitySuggestionRequest;
import com.tlcn.backend.academic.dto.LessonActivityRequest;
import com.tlcn.backend.mastery.entity.MasteryLevel;
import com.tlcn.backend.config.AcademicRedisCache;
import com.tlcn.backend.academic.util.LessonImageFile;
import com.tlcn.backend.user.dto.UserSummary;
import com.tlcn.backend.user.entity.Role;
import com.tlcn.backend.user.repository.StudentRepository;
import java.util.List;
import java.net.URI;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
public class LessonServiceImpl implements LessonService {
    private final LessonRepository repository;
    private final TopicRepository topics;
    private final QuestionRepository questions;
    private final AssessmentRepository assessments;
    private final AssessmentAttemptRepository attempts;
    private final LearningStepRepository learningSteps;
    private final StudentRepository students;
    private final KnowledgeMasteryRepository mastery;
    private final KnowledgeGapRepository gaps;
    private final StudentErrorRepository studentErrors;
    private final LessonImageStorage imageStorage;
    private final CurriculumAccessService curriculumAccess;
    private final AcademicRedisCache cache;
    private final LessonActivityCodec activityCodec;
    private final LessonActivitySuggestionService suggestions;

    public LessonServiceImpl(LessonRepository repository, TopicRepository topics,
            QuestionRepository questions, AssessmentRepository assessments, AssessmentAttemptRepository attempts,
            LearningStepRepository learningSteps, StudentRepository students,
            KnowledgeMasteryRepository mastery, KnowledgeGapRepository gaps,
            StudentErrorRepository studentErrors, LessonImageStorage imageStorage,
            CurriculumAccessService curriculumAccess, AcademicRedisCache cache, LessonActivityCodec activityCodec,
            LessonActivitySuggestionService suggestions) {
        this.repository = repository;
        this.topics = topics;
        this.questions = questions;
        this.assessments = assessments;
        this.attempts = attempts;
        this.learningSteps = learningSteps;
        this.students = students;
        this.mastery = mastery;
        this.gaps = gaps;
        this.studentErrors = studentErrors;
        this.imageStorage = imageStorage;
        this.curriculumAccess = curriculumAccess;
        this.cache = cache;
        this.activityCodec = activityCodec;
        this.suggestions = suggestions;
    }

    @Override
    @Transactional(readOnly = true)
    public List<LessonResponse> byTopic(Long id, UserSummary actor) {
        requireTopic(id, actor);
        return cache.getList("lessons:topic:" + id, LessonResponse.class,
                () -> repository.findByTopicIdOrderByNameAsc(id).stream().map(this::response).toList());
    }

    @Override
    @Transactional(readOnly = true)
    public LessonResponse get(Long id, UserSummary actor) {
        Lesson lesson = requireLesson(id, actor);
        return cache.get("lesson:" + id, LessonResponse.class, () -> response(lesson));
    }

    @Override
    @Transactional(readOnly = true)
    public LessonResponse getForStep(Long id, Long stepId, UserSummary actor) {
        if (actor == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        if (actor.role() != Role.STUDENT) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        var missing = new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy bài học.");
        var step = learningSteps.findById(stepId).orElseThrow(() -> missing);
        var path = step.getPath();
        var classroom = path.getClassroom();
        var lesson = step.getLesson();
        if (path.getStatus() == LearningPathStatus.DELETED || !actor.id().equals(path.getStudent().getId())
                || classroom == null || !students.isMemberOfClassroom(actor.id(), classroom.getId())
                || lesson == null || !id.equals(lesson.getId()) || !ClassroomLearningAccess.allows(classroom, lesson)) {
            throw missing;
        }
        LessonResponse full = response(lesson);
        // Select activities only after checking the student's classroom and step access.
        var level = mastery.findByStudentIdAndLessonIdAndClassroomId(actor.id(), id, classroom.getId())
                .map(item -> item.getMasteryLevel()).orElse(MasteryLevel.NOT_STARTED);
        var preferred = switch (level) {
            case NOT_STARTED, BEGINNING -> LessonActivityRequest.Difficulty.FOUNDATION;
            case DEVELOPING -> LessonActivityRequest.Difficulty.STANDARD;
            case PROFICIENT, MASTERED -> LessonActivityRequest.Difficulty.CHALLENGE;
        };
        var selected = full.activities().stream().filter(a -> a.difficulty() == preferred).toList();
        // Older lessons or partially authored lessons may not have every level.
        if (selected.isEmpty()) selected = full.activities();
        return new LessonResponse(full.id(), full.name(), full.description(), full.learningContent(), full.images(),
                full.topicId(), full.topicName(), full.subjectId(), full.subjectName(), selected);
    }

    @Override
    @Transactional
    public String uploadImage(Long id, MultipartFile file, UserSummary actor) {
        requireEditableLesson(id, actor);
        LessonImageFile image = LessonImageFile.read(file);
        return imageStorage.uploadLessonImage(actor.id(), image.bytes(), image.contentType());
    }

    @Override
    @Transactional(readOnly = true)
    public LessonActivityRequest suggestActivity(Long id, ActivitySuggestionRequest request, UserSummary actor) {
        return suggestions.suggest(requireEditableLesson(id, actor), request, actor);
    }

    @Override
    @Transactional
    public LessonResponse create(LessonRequest request, UserSummary actor) {
        Topic topic = requireEditableTopic(request.topicId(), actor);
        String name = normalizeName(request.name());
        ensureUnique(topic.getId(), name, null);
        Lesson lesson = new Lesson(name, trimDescription(request.description()),
                trimLearningContent(request.learningContent()), topic);
        if (request.images() != null) lesson.setImages(toImages(request.images()));
        if (request.activities() != null) lesson.setActivities(activityCodec.encode(request.activities()));
        Lesson saved = repository.save(lesson);
        cache.invalidateAll();
        return response(saved);
    }

    @Override
    @Transactional
    public LessonResponse update(Long id, LessonRequest request, UserSummary actor) {
        Lesson lesson = requireLesson(id, actor);
        requireEditableTopic(lesson.getTopic().getId(), actor);
        Topic topic = requireEditableTopic(request.topicId(), actor);
        String name = normalizeName(request.name());
        ensureUnique(topic.getId(), name, id);
        lesson.setName(name);
        lesson.setDescription(trimDescription(request.description()));
        lesson.setLearningContent(trimLearningContent(request.learningContent()));
        if (request.images() != null) lesson.setImages(toImages(request.images()));
        if (request.activities() != null) lesson.setActivities(activityCodec.encode(request.activities()));
        lesson.setTopic(topic);
        Lesson saved = repository.save(lesson);
        cache.invalidateAll();
        return response(saved);
    }

    @Override
    @Transactional
    public void delete(Long id, UserSummary actor) {
        Lesson lesson = requireEditableLesson(id, actor);
        if (learningSteps.existsByLessonId(id)) {
            throw new AcademicConflictException(
                    "Không thể xóa bài học vì vẫn còn bước lộ trình tham chiếu, kể cả lộ trình thuộc lớp đã xóa. "
                            + "Hãy xóa lộ trình liên quan trước để bảo toàn dữ liệu học tập.");
        }
        if (mastery.existsByLessonId(id) || gaps.existsByLessonId(id) || studentErrors.existsByLessonId(id)) {
            throw new AcademicConflictException(
                    "Không thể xóa bài học vì vẫn còn dữ liệu năng lực, khoảng trống kiến thức hoặc lỗi học sinh. "
                            + "Dữ liệu lịch sử này được giữ lại để bảo toàn kết quả học tập.");
        }
        List<Question> lessonQuestions = questions.findByLessonId(id);
        if (lessonQuestions.stream().anyMatch(question -> assessments.existsByQuestions_Id(question.getId())
                || attempts.existsByAnswers_Question_Id(question.getId()))) {
            throw new AcademicConflictException(
                    "Không thể xóa bài học vì câu hỏi đang nằm trong kho/bản kiểm tra hoặc có lượt làm bài. Xóa các đề liên quan trước.");
        }
        // Unused question-bank entries belong to the lesson and can be removed with it.
        questions.deleteAll(lessonQuestions);
        repository.delete(lesson);
        cache.invalidateAll();
    }

    private LessonResponse response(Lesson lesson) {
        Topic topic = lesson.getTopic();
        return new LessonResponse(lesson.getId(), lesson.getName(), lesson.getDescription(),
                lesson.getLearningContent(), lesson.getImages().stream().map(image -> new LessonImageRequest(
                        image.getUrl(), image.getAltText(), image.getCaption(), image.getPlacement(),
                        image.getAlignment(), image.getDisplaySize())).toList(),
                topic.getId(), topic.getName(),
                topic.getSubject().getId(), topic.getSubject().getName(), activityCodec.decode(lesson.getActivities()));
    }

    private List<LessonImage> toImages(List<LessonImageRequest> images) {
        if (images == null) return List.of();
        if (images.size() > 8) throw new AcademicBadRequestException("Mỗi bài học tối đa 8 ảnh.");
        return images.stream().map(image -> {
            String url = image.url().strip();
            try {
                URI uri = URI.create(url);
                if (!"https".equals(uri.getScheme()) || !"res.cloudinary.com".equals(uri.getHost())
                        || uri.getUserInfo() != null) {
                    throw new AcademicBadRequestException("Ảnh bài học cần được tải lên từ trình quản lý ảnh.");
                }
            } catch (IllegalArgumentException ex) {
                throw new AcademicBadRequestException("Đường dẫn ảnh bài học không hợp lệ.");
            }
            String placement = normalizeImageValue(image.placement(), "BEFORE_CONTENT", "AFTER_CONTENT");
            String alignment = normalizeImageValue(image.alignment(), "LEFT", "CENTER", "RIGHT");
            String displaySize = normalizeImageValue(image.displaySize(), "SMALL", "MEDIUM", "LARGE");
            return new LessonImage(url, trim(image.altText()), trim(image.caption()), placement, alignment, displaySize);
        }).toList();
    }

    private String normalizeImageValue(String value, String... allowed) {
        String normalized = value == null ? "" : value.strip().toUpperCase();
        for (String option : allowed) if (option.equals(normalized)) return normalized;
        throw new AcademicBadRequestException("Vị trí hoặc kích thước ảnh không hợp lệ.");
    }

    private String trim(String value) { return value == null || value.isBlank() ? null : value.strip(); }

    private Topic requireTopic(Long id, UserSummary actor) {
        Topic topic = topics.findById(id).orElseThrow(() -> new AcademicNotFoundException("Không tìm thấy chủ đề."));
        if (!curriculumAccess.canView(topic.getSubject(), actor)) throw new AcademicNotFoundException("Không tìm thấy chủ đề.");
        return topic;
    }

    private Topic requireEditableTopic(Long id, UserSummary actor) {
        Topic topic = requireTopic(id, actor);
        if (actor == null || (actor.role() != Role.ADMIN && actor.role() != Role.TEACHER)
                || (actor.role() == Role.ADMIN && topic.getSubject().getOwner() != null)) {
            throw new AcademicNotFoundException("Không tìm thấy chủ đề có quyền chỉnh sửa.");
        }
        if (topic.getSubject().getOwner() == null && (actor == null || actor.role() != Role.ADMIN)) {
            throw new AcademicConflictException("Chương trình chung chỉ đọc. Hãy lưu về bản riêng để chỉnh sửa.");
        }
        return topic;
    }

    private Lesson requireLesson(Long id, UserSummary actor) {
        Lesson lesson = repository.findById(id)
                .orElseThrow(() -> new AcademicNotFoundException("Không tìm thấy bài học."));
        if (!curriculumAccess.canView(lesson.getTopic().getSubject(), actor)) {
            throw new AcademicNotFoundException("Không tìm thấy bài học.");
        }
        return lesson;
    }

    private Lesson requireEditableLesson(Long id, UserSummary actor) {
        Lesson lesson = requireLesson(id, actor);
        requireEditableTopic(lesson.getTopic().getId(), actor);
        return lesson;
    }

    private void ensureUnique(Long topicId, String name, Long exceptId) {
        if (repository.existsByTopicIdAndNameIgnoreCase(topicId, name)
                && (exceptId == null || !repository.findById(exceptId).map(
                        lesson -> lesson.getTopic().getId().equals(topicId)
                                && lesson.getName().equalsIgnoreCase(name)).orElse(false))) {
            throw new AcademicConflictException("Bài học này đã tồn tại trong chủ đề.");
        }
    }

    private String normalizeName(String value) {
        if (value == null || value.isBlank()) throw new AcademicBadRequestException("Tên bài học không được để trống.");
        return value.strip();
    }

    private String trimDescription(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    private String trimLearningContent(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
