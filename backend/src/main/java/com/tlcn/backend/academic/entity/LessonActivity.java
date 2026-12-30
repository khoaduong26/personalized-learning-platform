package com.tlcn.backend.academic.entity;

import jakarta.persistence.*;
import com.tlcn.backend.academic.dto.LessonActivityRequest;

@Embeddable
public class LessonActivity {
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private LessonActivityRequest.Type type;
    @Column(nullable = false, length = 300)
    private String prompt;
    @Column(length = 300)
    private String hint;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private LessonActivityRequest.Difficulty difficulty;
    @Column(name = "activity_config", nullable = false, columnDefinition = "TEXT")
    private String config;

    protected LessonActivity() {}

    public LessonActivity(LessonActivityRequest.Type type, String prompt, String hint,
            LessonActivityRequest.Difficulty difficulty, String config) {
        this.type = type;
        this.prompt = prompt;
        this.hint = hint;
        this.difficulty = difficulty;
        this.config = config;
    }
    public LessonActivityRequest.Type getType() { return type; }
    public String getPrompt() { return prompt; }
    public String getHint() { return hint; }
    public LessonActivityRequest.Difficulty getDifficulty() { return difficulty; }
    public String getConfig() { return config; }
}
