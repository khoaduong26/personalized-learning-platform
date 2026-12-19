package com.tlcn.backend.assessment.entity;

import jakarta.persistence.Embeddable;

// Immutable feedback at submission, independent of subsequent assessments.
@Embeddable
public record PracticeResult(Double attemptScore, Double masteryScore, String masteryLevel, Long evidenceCount,
        Long distinctQuestionCount, Boolean sufficientEvidence, String gapStatus, String stepStatus,
        Double practiceTarget, String blockers) {}
