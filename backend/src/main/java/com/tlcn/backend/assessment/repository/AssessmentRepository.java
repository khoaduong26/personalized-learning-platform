package com.tlcn.backend.assessment.repository;

import com.tlcn.backend.assessment.entity.Assessment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AssessmentRepository extends JpaRepository<Assessment, Long> {
    List<Assessment> findByTeacherId(Long teacherId);

    List<Assessment> findByPublishedTrueOrderByCreatedAtDesc();

    List<Assessment> findByTeacherIdOrderByCreatedAtDesc(Long teacherId);

    @Query("select a from Assessment a where a.teacher.id = :teacherId and (a.deleted = false or a.deleted is null) order by a.createdAt desc")
    List<Assessment> findVisibleByTeacher(@Param("teacherId") Long teacherId);

    List<Assessment> findBySourceAssessmentId(Long sourceAssessmentId);

    List<Assessment> findDistinctByClassrooms_Id(Long classroomId);

    Optional<Assessment> findByIdAndTeacherId(Long id, Long teacherId);

    boolean existsByQuestions_Id(Long questionId);

    @Query("select distinct a from Assessment a join a.classrooms c, Student s left join s.additionalClassrooms extra "
            + "where a.published = true and (a.deleted = false or a.deleted is null) "
            + "and s.id = :studentId and (s.classroom.id = c.id or extra.id = c.id) order by a.createdAt desc")
    List<Assessment> findPublishedForStudent(@Param("studentId") Long studentId);
}
