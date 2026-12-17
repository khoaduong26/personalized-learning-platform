package com.tlcn.backend.mastery.repository;

import com.tlcn.backend.mastery.entity.KnowledgeMastery;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface KnowledgeMasteryRepository extends JpaRepository<KnowledgeMastery, Long> {
    List<KnowledgeMastery> findByStudentId(Long studentId);

    @Query("select m from KnowledgeMastery m where m.classroom.id = :classroomId")
    List<KnowledgeMastery> findByStudentClassroomId(@Param("classroomId") Long classroomId);
    List<KnowledgeMastery> findByClassroomId(Long classroomId);

    Optional<KnowledgeMastery> findByStudentIdAndLessonIdAndClassroomId(Long studentId, Long lessonId, Long classroomId);

    boolean existsByLessonId(Long lessonId);
}
