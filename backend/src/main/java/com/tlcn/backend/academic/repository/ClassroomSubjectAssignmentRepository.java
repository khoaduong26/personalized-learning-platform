package com.tlcn.backend.academic.repository;

import com.tlcn.backend.academic.entity.ClassroomSubjectAssignment;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ClassroomSubjectAssignmentRepository extends JpaRepository<ClassroomSubjectAssignment, Long> {
    List<ClassroomSubjectAssignment> findByClassroom_IdIn(Collection<Long> classroomIds);
    List<ClassroomSubjectAssignment> findBySubject_IdAndClassroom_IdIn(Long subjectId, Collection<Long> classroomIds);
    void deleteBySubject_IdAndClassroom_Teacher_Id(Long subjectId, Long teacherId);
    void deleteBySubject_Id(Long subjectId);
    void deleteByClassroom_Id(Long classroomId);
}
