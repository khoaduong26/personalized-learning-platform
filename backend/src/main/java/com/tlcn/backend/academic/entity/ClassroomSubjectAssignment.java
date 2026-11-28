package com.tlcn.backend.academic.entity;

import com.tlcn.backend.classroom.entity.Classroom;
import jakarta.persistence.*;

@Entity
@Table(name = "classroom_subject_assignments", uniqueConstraints = @UniqueConstraint(
        name = "uk_classroom_subject_assignment", columnNames = { "classroom_id", "subject_id" }))
public class ClassroomSubjectAssignment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "classroom_id", nullable = false)
    private Classroom classroom;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "subject_id", nullable = false)
    private Subject subject;

    protected ClassroomSubjectAssignment() {
    }

    public ClassroomSubjectAssignment(Classroom classroom, Subject subject) {
        this.classroom = classroom;
        this.subject = subject;
    }

    public Long getId() { return id; }
    public Classroom getClassroom() { return classroom; }
    public Subject getSubject() { return subject; }
}
