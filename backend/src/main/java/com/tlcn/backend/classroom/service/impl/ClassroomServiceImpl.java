package com.tlcn.backend.classroom.service.impl;

import com.tlcn.backend.classroom.service.ClassroomService;
import com.tlcn.backend.classroom.dto.*;
import com.tlcn.backend.classroom.entity.Classroom;
import com.tlcn.backend.classroom.repository.ClassroomRepository;
import com.tlcn.backend.academic.repository.ClassroomSubjectAssignmentRepository;
import com.tlcn.backend.academic.entity.ClassroomSubjectAssignment;
import com.tlcn.backend.academic.entity.Subject;
import com.tlcn.backend.academic.repository.SubjectRepository;
import com.tlcn.backend.assessment.repository.AssessmentRepository;
import com.tlcn.backend.assessment.repository.AssessmentAttemptRepository;
import com.tlcn.backend.learningpath.repository.LearningPathRepository;
import com.tlcn.backend.learningpath.entity.LearningPathStatus;
import com.tlcn.backend.mastery.repository.KnowledgeMasteryRepository;
import com.tlcn.backend.mastery.repository.KnowledgeGapRepository;
import com.tlcn.backend.user.dto.UserSummary;
import com.tlcn.backend.user.entity.Role;
import com.tlcn.backend.user.entity.Student;
import com.tlcn.backend.user.entity.Teacher;
import com.tlcn.backend.user.entity.UserStatus;
import com.tlcn.backend.user.repository.StudentRepository;
import com.tlcn.backend.user.repository.TeacherRepository;
import java.util.List;
import java.util.Locale;
import java.time.Instant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import com.tlcn.backend.classroom.service.ClassroomNotFoundException;
import com.tlcn.backend.classroom.service.ClassroomConflictException;

@Service
public class ClassroomServiceImpl implements ClassroomService {
    private final ClassroomRepository classrooms;
    private final TeacherRepository teachers;
    private final StudentRepository students;
    private final AssessmentRepository assessments;
    private final AssessmentAttemptRepository attempts;
    private final LearningPathRepository learningPaths;
    private final ClassroomSubjectAssignmentRepository curriculumAssignments;
    private final SubjectRepository subjects;
    private final KnowledgeMasteryRepository mastery;
    private final KnowledgeGapRepository gaps;

    public ClassroomServiceImpl(ClassroomRepository classrooms, TeacherRepository teachers,
            StudentRepository students, AssessmentRepository assessments, AssessmentAttemptRepository attempts,
            LearningPathRepository learningPaths, ClassroomSubjectAssignmentRepository curriculumAssignments,
            SubjectRepository subjects, KnowledgeMasteryRepository mastery, KnowledgeGapRepository gaps) {
        this.classrooms = classrooms;
        this.teachers = teachers;
        this.students = students;
        this.assessments = assessments;
        this.attempts = attempts;
        this.learningPaths = learningPaths;
        this.curriculumAssignments = curriculumAssignments;
        this.subjects = subjects;
        this.mastery = mastery;
        this.gaps = gaps;
    }

    @Transactional(readOnly = true)
    public List<ClassroomResponse> list(UserSummary actor) {
        List<Classroom> items = actor.role() == Role.ADMIN
                ? classrooms.findAllByOrderByNameAsc()
                : classrooms.findByTeacherIdOrderByNameAsc(actor.id());
        return items.stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public ClassroomResponse get(Long id, UserSummary actor) {
        return toResponse(requireAccessible(id, actor));
    }

    @Transactional
    public ClassroomResponse create(ClassroomRequest request, UserSummary actor) {
        String name = normalize(request.name(), "Tên lớp không được để trống.");
        String year = validateSchoolYear(request.schoolYear());
        Teacher owner = ownerForCreate(request.teacherId(), actor);
        Classroom classroom = classrooms.save(new Classroom(name, year, owner));
        if (request.subjectIds() != null) replaceCurriculumAssignments(classroom, request.subjectIds(), actor);
        return toResponse(classroom);
    }

    @Transactional
    public ClassroomResponse update(Long id, ClassroomRequest request, UserSummary actor) {
        Classroom classroom = requireAccessible(id, actor);
        classroom.setName(normalize(request.name(), "Tên lớp không được để trống."));
        classroom.setSchoolYear(validateSchoolYear(request.schoolYear()));
        if (request.subjectIds() != null) replaceCurriculumAssignments(classroom, request.subjectIds(), actor);
        return toResponse(classrooms.save(classroom));
    }

    @Transactional
    public void delete(Long id, UserSummary actor) {
        Classroom classroom = requireAccessible(id, actor);

        // Keep student accounts and learning history while removing this class membership.
        List<Student> members = students.findMembersOfClassroom(id);
        members.forEach(student -> student.removeClassroom(id));
        students.saveAll(members);

        // Remove class copies from the visible list while retaining their attempt history and bank source.
        var assignedAssessments = assessments.findDistinctByClassrooms_Id(id);
        assignedAssessments.forEach(assessment -> {
            assessment.getClassrooms().removeIf(assigned -> id.equals(assigned.getId()));
            if (assessment.getSourceAssessment() != null && assessment.getClassrooms().isEmpty()) {
                assessment.setDeleted(true);
                if (!attempts.existsByAssessmentId(assessment.getId())) assessment.setQuestions(List.of());
            }
        });
        assessments.saveAll(assignedAssessments);

        // Preserve history, but stop active paths belonging to the deleted class.
        var classPaths = learningPaths.findByClassroomId(id);
        classPaths.forEach(path -> {
            if (path.getStatus() == LearningPathStatus.ACTIVE) {
                path.setStatus(LearningPathStatus.ARCHIVED);
                path.setUpdatedAt(Instant.now());
            }
            path.setClassroom(null);
        });
        learningPaths.saveAll(classPaths);

        // Keep historical results while removing references to the deleted class.
        mastery.findByClassroomId(id).forEach(record -> record.setClassroom(null));
        gaps.findByClassroomId(id).forEach(gap -> gap.setClassroom(null));
        attempts.findByClassroomId(id).forEach(attempt -> attempt.setClassroom(null));

        curriculumAssignments.deleteByClassroom_Id(id);

        classrooms.delete(classroom);
    }

    @Transactional(readOnly = true)
    public List<StudentSummary> students(Long classroomId, String search, UserSummary actor) {
        requireAccessible(classroomId, actor);
        String query = search == null ? "" : search.strip().toLowerCase(Locale.ROOT);
        return students.findMembersOfClassroom(classroomId).stream()
                .filter(student -> query.isEmpty() || student.getFullName().toLowerCase(Locale.ROOT).contains(query)
                        || student.getEmail().toLowerCase(Locale.ROOT).contains(query))
                .map(StudentSummary::from).toList();
    }

    @Transactional(readOnly = true)
    public List<TeacherOption> teachers(UserSummary actor) {
        requireAdmin(actor);
        return teachers.findAllByOrderByFullNameAsc().stream().map(TeacherOption::from).toList();
    }

    @Transactional(readOnly = true)
    public List<StudentCandidate> findCandidate(String email, UserSummary actor) {
        requireStaff(actor);
        String normalizedEmail = normalize(email, "Vui lòng nhập email học sinh.").toLowerCase(Locale.ROOT);
        return students.findByEmailIgnoreCaseAndStatus(normalizedEmail, UserStatus.ACTIVE)
                .map(StudentCandidate::from).stream().toList();
    }

    @Transactional
    public StudentSummary enroll(Long classroomId, Long studentId, UserSummary actor) {
        Classroom classroom = requireAccessible(classroomId, actor);
        Student student = students.findByIdForUpdate(studentId)
                .orElseThrow(() -> new ClassroomNotFoundException("Không tìm thấy học sinh."));
        if (student.getStatus() != UserStatus.ACTIVE) {
            throw new ClassroomConflictException("Chỉ có thể thêm học sinh đã kích hoạt tài khoản.");
        }
        if (student.belongsToClassroom(classroomId))
            throw new ClassroomConflictException("Học sinh đã thuộc lớp này.");
        student.addClassroom(classroom);
        return StudentSummary.from(students.save(student));
    }

    @Transactional(readOnly = true)
    public StudentSummary getStudent(Long studentId, UserSummary actor) {
        Student student = students.findById(studentId)
                .orElseThrow(() -> new ClassroomNotFoundException("Không tìm thấy học sinh."));
        if (student.getClassrooms().isEmpty())
            throw new ClassroomNotFoundException("Học sinh chưa thuộc lớp nào.");
        if (student.getClassrooms().stream().noneMatch(classroom -> {
            try { requireAccessible(classroom.getId(), actor); return true; }
            catch (ClassroomNotFoundException exception) { return false; }
        })) throw new ClassroomNotFoundException("Không tìm thấy học sinh.");
        return StudentSummary.from(student);
    }

    @Transactional
    public void removeStudent(Long classroomId, Long studentId, UserSummary actor) {
        requireAccessible(classroomId, actor);
        Student student = students.findByIdForUpdate(studentId)
                .orElseThrow(() -> new ClassroomNotFoundException("Không tìm thấy học sinh."));
        if (!student.belongsToClassroom(classroomId)) {
            throw new ClassroomNotFoundException("Học sinh không thuộc lớp này.");
        }
        student.removeClassroom(classroomId);
        students.save(student);
    }

    @Transactional
    public StudentSummary updateStudent(Long studentId, StudentUpdateRequest request, UserSummary actor) {
        if (actor.role() != Role.ADMIN)
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Giáo viên không được sửa hồ sơ học sinh.");
        Student student = students.findById(studentId)
                .orElseThrow(() -> new ClassroomNotFoundException("Không tìm thấy học sinh."));
        if (student.getClassrooms().isEmpty())
            throw new ClassroomNotFoundException("Học sinh chưa thuộc lớp nào.");
        if (student.getClassrooms().stream().noneMatch(classroom -> {
            try { requireAccessible(classroom.getId(), actor); return true; }
            catch (ClassroomNotFoundException exception) { return false; }
        })) throw new ClassroomNotFoundException("Không tìm thấy học sinh.");
        student.setFullName(normalize(request.fullName(), "Tên học sinh không được để trống."));
        student.setSex(request.sex() == null || request.sex().isBlank() ? null : request.sex().strip());
        student.setDateOfBirth(request.dateOfBirth());
        return StudentSummary.from(students.save(student));
    }

    private ClassroomResponse toResponse(Classroom classroom) {
        List<Long> subjectIds = curriculumAssignments.findByClassroom_IdIn(List.of(classroom.getId())).stream()
                .map(assignment -> assignment.getSubject().getId()).toList();
        return ClassroomResponse.from(classroom, Math.toIntExact(students.countMembersOfClassroom(classroom.getId())),
                subjectIds);
    }

    private void replaceCurriculumAssignments(Classroom classroom, List<Long> requestedIds, UserSummary actor) {
        if (actor.role() != Role.TEACHER) {
            if (!requestedIds.isEmpty()) {
                throw new ClassroomConflictException("Chỉ giáo viên phụ trách mới được giao chương trình riêng cho lớp.");
            }
            return;
        }
        var uniqueIds = new java.util.LinkedHashSet<>(requestedIds);
        List<Subject> requestedSubjects = subjects.findAllById(uniqueIds);
        if (requestedSubjects.size() != uniqueIds.size() || requestedSubjects.stream().anyMatch(subject ->
                subject.getOwner() == null || !subject.getOwner().getId().equals(actor.id()))) {
            throw new ClassroomConflictException("Chỉ có thể chọn chương trình riêng thuộc tài khoản của bạn.");
        }
        curriculumAssignments.deleteByClassroom_Id(classroom.getId());
        curriculumAssignments.saveAll(requestedSubjects.stream()
                .map(subject -> new ClassroomSubjectAssignment(classroom, subject)).toList());
    }

    private Classroom requireAccessible(Long classroomId, UserSummary actor) {
        if (actor.role() == Role.ADMIN) {
            return classrooms.findById(classroomId)
                    .orElseThrow(() -> new ClassroomNotFoundException("Không tìm thấy lớp học."));
        }
        return classrooms.findByIdAndTeacherId(classroomId, actor.id())
                .orElseThrow(() -> new ClassroomNotFoundException("Không tìm thấy lớp học."));
    }

    private Teacher ownerForCreate(Long requestedTeacherId, UserSummary actor) {
        Long teacherId = actor.role() == Role.ADMIN ? requestedTeacherId : actor.id();
        if (teacherId == null)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Admin cần chọn giáo viên phụ trách lớp.");
        return teachers.findById(teacherId)
                .orElseThrow(() -> new ClassroomNotFoundException("Không tìm thấy giáo viên."));
    }

    private void requireAdmin(UserSummary actor) {
        if (actor.role() != Role.ADMIN)
            throw new ClassroomNotFoundException("Không tìm thấy dữ liệu.");
    }

    private void requireStaff(UserSummary actor) {
        if (actor.role() != Role.ADMIN && actor.role() != Role.TEACHER)
            throw new ClassroomNotFoundException("Không tìm thấy dữ liệu.");
    }

    private String normalize(String value, String message) {
        if (value == null || value.isBlank())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
        return value.strip();
    }

    private String validateSchoolYear(String value) {
        String year = normalize(value, "Vui lòng nhập năm học.");
        if (!year.matches("\\d{4}-\\d{4}"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Năm học cần theo dạng YYYY-YYYY.");
        int start = Integer.parseInt(year.substring(0, 4));
        int end = Integer.parseInt(year.substring(5, 9));
        if (end != start + 1)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Năm học phải gồm hai năm liên tiếp.");
        return year;
    }
}
