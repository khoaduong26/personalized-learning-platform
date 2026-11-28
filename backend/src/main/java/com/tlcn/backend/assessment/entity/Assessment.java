package com.tlcn.backend.assessment.entity;

import com.tlcn.backend.user.entity.Teacher;
import com.tlcn.backend.classroom.entity.Classroom;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "assessments")
public class Assessment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 180)
    private String title;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private AssessmentType type;
    private Integer durationMinutes;
    @Column
    private Integer maxAttempts;
    @Column(nullable = false)
    private boolean published;
    @Column
    private Boolean deleted = false;
    @Column(nullable = false, updatable = false)
    private Instant createdAt = Instant.now();
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "teacher_id")
    private Teacher teacher;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "source_assessment_id")
    private Assessment sourceAssessment;
    @ManyToMany
    @JoinTable(name = "assessment_classrooms", joinColumns = @JoinColumn(name = "assessment_id"), inverseJoinColumns = @JoinColumn(name = "classroom_id"))
    private List<Classroom> classrooms = new ArrayList<>();
    @ManyToMany
    @JoinTable(name = "assessment_questions", joinColumns = @JoinColumn(name = "assessment_id"), inverseJoinColumns = @JoinColumn(name = "question_id"))
    @OrderColumn(name = "display_order")
    private List<Question> questions = new ArrayList<>();

    public Assessment() {
    }

    public Long getId() {
        return id;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public AssessmentType getType() {
        return type;
    }

    public void setType(AssessmentType type) {
        this.type = type;
    }

    public Integer getDurationMinutes() {
        return durationMinutes;
    }

    public void setDurationMinutes(Integer durationMinutes) {
        this.durationMinutes = durationMinutes;
    }

    public Integer getMaxAttempts() { return maxAttempts; }

    public void setMaxAttempts(Integer value) { maxAttempts = value; }

    public boolean isPublished() {
        return published;
    }

    public void setPublished(boolean published) {
        this.published = published;
    }

    public boolean isDeleted() { return Boolean.TRUE.equals(deleted); }

    public void setDeleted(boolean value) { deleted = value; }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Teacher getTeacher() {
        return teacher;
    }

    public void setTeacher(Teacher teacher) {
        this.teacher = teacher;
    }

    public Assessment getSourceAssessment() { return sourceAssessment; }

    public void setSourceAssessment(Assessment value) { sourceAssessment = value; }

    public void setQuestions(List<Question> questions) {
        this.questions.clear();
        this.questions.addAll(questions);
    }

    public List<Classroom> getClassrooms() {
        return classrooms;
    }

    public void setClassrooms(List<Classroom> values) {
        classrooms.clear();
        classrooms.addAll(values);
    }

    public List<Question> getQuestions() {
        return questions;
    }
}
