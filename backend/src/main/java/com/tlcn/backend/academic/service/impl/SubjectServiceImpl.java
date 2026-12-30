package com.tlcn.backend.academic.service.impl;

import com.tlcn.backend.academic.dto.SubjectRequest;
import com.tlcn.backend.academic.dto.SubjectResponse;
import com.tlcn.backend.academic.dto.SubjectClassroomView;
import com.tlcn.backend.academic.dto.StudentClassroomCurriculumView;
import com.tlcn.backend.academic.entity.ClassroomSubjectAssignment;
import com.tlcn.backend.academic.entity.Subject;
import com.tlcn.backend.academic.entity.Topic;
import com.tlcn.backend.academic.entity.Lesson;
import com.tlcn.backend.academic.repository.LessonRepository;
import com.tlcn.backend.academic.repository.SubjectRepository;
import com.tlcn.backend.academic.repository.TopicRepository;
import com.tlcn.backend.academic.repository.ClassroomSubjectAssignmentRepository;
import com.tlcn.backend.academic.service.CurriculumAccessService;
import com.tlcn.backend.academic.service.AcademicConflictException;
import com.tlcn.backend.academic.service.AcademicBadRequestException;
import com.tlcn.backend.academic.service.AcademicNotFoundException;
import com.tlcn.backend.academic.service.SubjectService;
import com.tlcn.backend.academic.service.TopicService;
import com.tlcn.backend.config.AcademicRedisCache;
import com.tlcn.backend.assessment.entity.Blank;
import com.tlcn.backend.assessment.entity.FillBlankQuestion;
import com.tlcn.backend.assessment.entity.MultipleChoiceQuestion;
import com.tlcn.backend.assessment.entity.Option;
import com.tlcn.backend.assessment.entity.Question;
import com.tlcn.backend.assessment.entity.ShortAnswerQuestion;
import com.tlcn.backend.assessment.repository.QuestionRepository;
import com.tlcn.backend.user.dto.UserSummary;
import com.tlcn.backend.user.entity.Role;
import com.tlcn.backend.user.entity.User;
import com.tlcn.backend.user.repository.UserRepository;
import com.tlcn.backend.user.entity.Student;
import com.tlcn.backend.user.repository.StudentRepository;
import com.tlcn.backend.classroom.entity.Classroom;
import com.tlcn.backend.classroom.repository.ClassroomRepository;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.hibernate.Hibernate;

@Service
public class SubjectServiceImpl implements SubjectService {
    private final SubjectRepository repository;
    private final TopicRepository topics;
    private final LessonRepository lessons;
    private final UserRepository users;
    private final TopicService topicService;
    private final QuestionRepository questions;
    private final CurriculumAccessService curriculumAccess;
    private final ClassroomRepository classrooms;
    private final ClassroomSubjectAssignmentRepository assignments;
    private final StudentRepository students;
    private final AcademicRedisCache cache;

    public SubjectServiceImpl(SubjectRepository repository, TopicRepository topics,
            LessonRepository lessons, UserRepository users, TopicService topicService, QuestionRepository questions,
            CurriculumAccessService curriculumAccess, ClassroomRepository classrooms,
            ClassroomSubjectAssignmentRepository assignments, StudentRepository students,
            AcademicRedisCache cache) {
        this.repository = repository;
        this.topics = topics;
        this.lessons = lessons;
        this.users = users;
        this.topicService = topicService;
        this.questions = questions;
        this.curriculumAccess = curriculumAccess;
        this.classrooms = classrooms;
        this.assignments = assignments;
        this.students = students;
        this.cache = cache;
    }

    @Override
    @Transactional(readOnly = true)
    public List<SubjectResponse> findAll(UserSummary actor) {
        requireSignedIn(actor);
        List<Subject> visible = actor.role() == Role.STUDENT
                ? curriculumAccess.subjectsForStudent(actor.id())
                : actor.role() == Role.ADMIN
                ? repository.findAllByOrderByNameAsc()
                : repository.findVisibleForOwner(actor.id());
        return visible.stream().map(this::response).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public SubjectResponse get(Long id, UserSummary actor) {
        requireSignedIn(actor);
        Subject subject = requireVisibleSubject(id, actor);
        return cache.get("subject:" + id, SubjectResponse.class, () -> response(subject));
    }

    @Override
    @Transactional
    public SubjectResponse create(SubjectRequest request, UserSummary actor) {
        requireTeacherOrAdmin(actor);
        String name = normalizeName(request.name());
        User owner = actor.role() == Role.ADMIN ? null : requireUser(actor.id());
        ensureNameAvailable(name, owner == null ? null : owner.getId(), null);
        Subject saved = repository.save(new Subject(name, owner));
        cache.invalidateAll();
        return response(saved);
    }

    @Override
    @Transactional
    public SubjectResponse update(Long id, SubjectRequest request, UserSummary actor) {
        Subject subject = requireEditableSubject(id, actor);
        String name = normalizeName(request.name());
        ensureNameAvailable(name, subject.getOwner() == null ? null : subject.getOwner().getId(), subject.getId());
        subject.setName(name);
        Subject saved = repository.save(subject);
        cache.invalidateAll();
        return response(saved);
    }

    @Override
    @Transactional
    public void delete(Long id, UserSummary actor) {
        Subject subject = requireEditableSubject(id, actor);
        assignments.deleteBySubject_Id(id);
        topics.findBySubjectIdOrderByNameAsc(id)
                .forEach(topic -> topicService.delete(topic.getId(), actor));
        repository.delete(subject);
        cache.invalidateAll();
    }

    @Override
    @Transactional
    public SubjectResponse copy(Long id, UserSummary actor) {
        requireTeacher(actor);
        Subject source = requireVisibleSubject(id, actor);
        if (source.getOwner() != null) {
            throw new AcademicConflictException("Chỉ có thể lưu bản sao từ chương trình chung.");
        }
        User owner = requireUser(actor.id());
        String copyName = copyName(source.getName());
        if (repository.existsByNameIgnoreCaseAndOwner_Id(copyName, owner.getId())) {
            throw new AcademicConflictException("Bạn đã có bản riêng của môn học này.");
        }

        Subject copy = repository.save(new Subject(copyName, owner));
        for (Topic sourceTopic : topics.findBySubjectIdOrderByNameAsc(source.getId())) {
            Topic topicCopy = topics.save(new Topic(sourceTopic.getName(), copy));
            for (Lesson sourceLesson : lessons.findByTopicIdOrderByNameAsc(sourceTopic.getId())) {
                Lesson lessonCopy = lessons.save(new Lesson(sourceLesson.getName(), sourceLesson.getDescription(),
                        sourceLesson.getLearningContent(), topicCopy));
                lessonCopy.setImages(sourceLesson.getImages().stream().map(image -> new com.tlcn.backend.academic.entity.LessonImage(
                        image.getUrl(), image.getAltText(), image.getCaption(), image.getPlacement(),
                        image.getAlignment(), image.getDisplaySize())).toList());
                lessonCopy.setActivities(sourceLesson.getActivities().stream().map(activity ->
                        new com.tlcn.backend.academic.entity.LessonActivity(activity.getType(), activity.getPrompt(),
                                activity.getHint(), activity.getDifficulty(), activity.getConfig())).toList());
                lessons.save(lessonCopy);
                for (Question sourceQuestion : questions.findByLessonId(sourceLesson.getId())) {
                    questions.save(copyQuestion(sourceQuestion, lessonCopy));
                }
            }
        }
        cache.invalidateAll();
        return response(copy);
    }

    @Override
    @Transactional(readOnly = true)
    public List<SubjectClassroomView> classroomAssignments(Long id, UserSummary actor) {
        requireTeacher(actor);
        requirePrivateSubjectForAssignment(id, actor);
        List<Classroom> ownedClassrooms = classrooms.findByTeacherIdOrderByNameAsc(actor.id());
        Set<Long> classroomIds = ownedClassrooms.stream().map(Classroom::getId).collect(Collectors.toSet());
        Set<Long> assignedIds = (classroomIds.isEmpty() ? List.<ClassroomSubjectAssignment>of()
                : assignments.findBySubject_IdAndClassroom_IdIn(id, classroomIds)).stream()
                .map(item -> item.getClassroom().getId()).collect(Collectors.toSet());
        return ownedClassrooms.stream().map(classroom -> new SubjectClassroomView(classroom.getId(),
                classroom.getName(), classroom.getSchoolYear(), assignedIds.contains(classroom.getId()))).toList();
    }

    @Override
    @Transactional
    public List<SubjectClassroomView> assignClassrooms(Long id, List<Long> requestedClassroomIds,
            UserSummary actor) {
        requireTeacher(actor);
        Subject subject = requirePrivateSubjectForAssignment(id, actor);
        Set<Long> requestedIds = requestedClassroomIds == null ? Set.of() : Set.copyOf(requestedClassroomIds);
        List<Classroom> ownedClassrooms = classrooms.findByTeacherIdOrderByNameAsc(actor.id());
        Set<Long> ownedIds = ownedClassrooms.stream().map(Classroom::getId).collect(Collectors.toSet());
        if (!ownedIds.containsAll(requestedIds)) {
            throw new AcademicNotFoundException("Không tìm thấy một hoặc nhiều lớp được chọn.");
        }

        assignments.deleteBySubject_IdAndClassroom_Teacher_Id(id, actor.id());
        assignments.saveAll(ownedClassrooms.stream().filter(classroom -> requestedIds.contains(classroom.getId()))
                .map(classroom -> new ClassroomSubjectAssignment(classroom, subject)).toList());
        return classroomAssignments(id, actor);
    }

    @Override
    @Transactional(readOnly = true)
    public List<StudentClassroomCurriculumView> assignedProgramsByStudentClassroom(UserSummary actor) {
        if (actor == null || actor.role() != Role.STUDENT) {
            throw new AcademicNotFoundException("Không tìm thấy chương trình học.");
        }
        Student student = students.findById(actor.id())
                .orElseThrow(() -> new AcademicNotFoundException("Không tìm thấy học sinh."));
        List<Classroom> memberships = student.getClassrooms().stream()
                .sorted(java.util.Comparator.comparing(Classroom::getName, String.CASE_INSENSITIVE_ORDER)).toList();
        Set<Long> classroomIds = memberships.stream().map(Classroom::getId).collect(Collectors.toSet());
        var assignmentsByClassroom = classroomIds.isEmpty() ? List.<ClassroomSubjectAssignment>of()
                : assignments.findByClassroom_IdIn(classroomIds);
        java.util.Map<Long, List<Subject>> programsByClassroom = assignmentsByClassroom.stream()
                .collect(Collectors.groupingBy(item -> item.getClassroom().getId(),
                        Collectors.mapping(ClassroomSubjectAssignment::getSubject, Collectors.toList())));
        return memberships.stream().map(classroom -> new StudentClassroomCurriculumView(classroom.getId(),
                classroom.getName(), classroom.getSchoolYear(), programsByClassroom
                        .getOrDefault(classroom.getId(), List.of()).stream().distinct()
                        .sorted(java.util.Comparator.comparing(Subject::getName, String.CASE_INSENSITIVE_ORDER))
                        .map(this::response).toList())).toList();
    }

    private String copyName(String sourceName) {
        String suffix = " - copy";
        return appendSuffix(sourceName, suffix);
    }

    private String appendSuffix(String sourceName, String suffix) {
        int maxBaseCodePoints = 120 - suffix.codePointCount(0, suffix.length());
        int sourceCodePoints = sourceName.codePointCount(0, sourceName.length());
        int retainedCodePoints = Math.min(sourceCodePoints, maxBaseCodePoints);
        int end = sourceName.offsetByCodePoints(0, retainedCodePoints);
        return sourceName.substring(0, end).stripTrailing() + suffix;
    }

    private Question copyQuestion(Question source, Lesson targetLesson) {
        source = (Question) Hibernate.unproxy(source);
        Question copy;
        if (source instanceof MultipleChoiceQuestion original) {
            MultipleChoiceQuestion multipleChoice = new MultipleChoiceQuestion();
            multipleChoice.setAllowMultiple(original.isAllowMultiple());
            multipleChoice.setOptions(original.getOptions().stream().map(option -> {
                Option optionCopy = new Option();
                optionCopy.setName(option.getName());
                optionCopy.setCorrect(option.isCorrect());
                optionCopy.setDisplayOrder(option.getDisplayOrder());
                return optionCopy;
            }).toList());
            copy = multipleChoice;
        } else if (source instanceof FillBlankQuestion original) {
            FillBlankQuestion fillBlank = new FillBlankQuestion();
            fillBlank.setCaseSensitive(original.isCaseSensitive());
            fillBlank.setBlanks(original.getBlanks().stream().map(blank -> {
                Blank blankCopy = new Blank();
                blankCopy.setCorrectAnswer(blank.getCorrectAnswer());
                blankCopy.setPosition(blank.getPosition());
                return blankCopy;
            }).toList());
            copy = fillBlank;
        } else if (source instanceof ShortAnswerQuestion original) {
            ShortAnswerQuestion shortAnswer = new ShortAnswerQuestion();
            shortAnswer.setCaseSensitive(original.isCaseSensitive());
            shortAnswer.setCorrectAnswer(original.getCorrectAnswer());
            copy = shortAnswer;
        } else {
            throw new AcademicConflictException("Có dạng câu hỏi không thể sao chép trong chương trình này.");
        }
        copy.setContent(source.getContent());
        copy.setDifficulty(source.getDifficulty());
        copy.setScore(source.getScore());
        copy.setLesson(targetLesson);
        copy.setAiGenerated(source.isAiGenerated());
        copy.setApprovalStatus(source.getApprovalStatus());
        copy.setExplanation(source.getExplanation());
        return copy;
    }

    private SubjectResponse response(Subject subject) {
        Long ownerId = subject.getOwner() == null ? null : subject.getOwner().getId();
        return new SubjectResponse(subject.getId(), subject.getName(),
                (int) topics.countBySubjectId(subject.getId()), ownerId, ownerId == null);
    }

    private Subject requireVisibleSubject(Long id, UserSummary actor) {
        Subject subject = repository.findById(id)
                .orElseThrow(() -> new AcademicNotFoundException("Không tìm thấy môn học."));
        if (!curriculumAccess.canView(subject, actor)) {
            throw new AcademicNotFoundException("Không tìm thấy môn học.");
        }
        return subject;
    }

    private Subject requirePrivateSubjectForAssignment(Long id, UserSummary actor) {
        Subject subject = requireVisibleSubject(id, actor);
        if (subject.getOwner() == null || !subject.getOwner().getId().equals(actor.id())) {
            throw new AcademicConflictException(
                    "Chỉ có thể giao chương trình riêng của bạn. Hãy lưu chương trình chung thành bản riêng trước.");
        }
        return subject;
    }

    private Subject requireEditableSubject(Long id, UserSummary actor) {
        requireTeacherOrAdmin(actor);
        Subject subject = requireVisibleSubject(id, actor);
        if (subject.getOwner() == null && actor.role() != Role.ADMIN) {
            throw new AcademicConflictException("Chương trình chung chỉ đọc. Hãy lưu về bản riêng để chỉnh sửa.");
        }
        return subject;
    }

    private void ensureNameAvailable(String name, Long ownerId, Long excludedId) {
        boolean duplicate = ownerId == null
                ? repository.existsByNameIgnoreCaseAndOwnerIsNull(name)
                : repository.existsByNameIgnoreCaseAndOwner_Id(name, ownerId);
        if (duplicate && (excludedId == null || !repository.findById(excludedId)
                .map(subject -> subject.getName().equalsIgnoreCase(name)).orElse(false))) {
            throw new AcademicConflictException("Tên môn học đã tồn tại trong danh sách của bạn.");
        }
    }

    private String normalizeName(String name) {
        if (name == null || name.isBlank()) {
            throw new AcademicBadRequestException("Tên môn học không được để trống.");
        }
        return name.strip();
    }

    private User requireUser(Long id) {
        return users.findById(id).orElseThrow(() -> new AcademicNotFoundException("Không tìm thấy tài khoản."));
    }

    private void requireTeacher(UserSummary actor) {
        if (actor == null || actor.role() != Role.TEACHER) {
            throw new AcademicNotFoundException("Không tìm thấy chương trình học.");
        }
    }

    private void requireTeacherOrAdmin(UserSummary actor) {
        if (actor == null || (actor.role() != Role.TEACHER && actor.role() != Role.ADMIN)) {
            throw new AcademicNotFoundException("Không tìm thấy chương trình học.");
        }
    }

    private void requireSignedIn(UserSummary actor) {
        if (actor == null) throw new AcademicNotFoundException("Không tìm thấy chương trình học.");
    }
}
