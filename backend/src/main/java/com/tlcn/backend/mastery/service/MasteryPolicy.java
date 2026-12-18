package com.tlcn.backend.mastery.service;

import com.tlcn.backend.mastery.entity.GapPriority;
import com.tlcn.backend.mastery.entity.GapStatus;
import com.tlcn.backend.mastery.entity.MasteryLevel;
import com.tlcn.backend.learningpath.entity.LearningPathStatus;
import com.tlcn.backend.learningpath.entity.LearningStep;
import com.tlcn.backend.learningpath.entity.LearningStepStatus;
import java.util.ArrayList;
import java.util.List;

public final class MasteryPolicy {
    public static final int BEGINNING_UPPER_BOUND = 50;
    public static final int GAP_THRESHOLD = 75;
    public static final int STEP_TARGET_SCORE = GAP_THRESHOLD;
    public static final int MASTERED_THRESHOLD = 90;
    public static final int MIN_DISTINCT_QUESTIONS = 5;
    public static final int MIN_VALID_ATTEMPTS = 2;

    private MasteryPolicy() {}

    public static double target(Double configured) {
        return configured == null ? STEP_TARGET_SCORE : configured;
    }

    public static double targetForStep(LearningStep step) {
        if (step.getPath().getStatus() == LearningPathStatus.ACTIVE
                && step.getStatus() != LearningStepStatus.COMPLETED) {
            return STEP_TARGET_SCORE;
        }
        return target(step.getTargetScore());
    }

    public static double score(long correct, int assigned) {
        if (assigned <= 0 || correct < 0 || correct > assigned) throw new IllegalArgumentException();
        return 100.0 * correct / assigned;
    }

    public static double update(Double previous, double score) {
        return previous == null ? score : (previous + score) / 2;
    }

    public static MasteryLevel level(Double score) {
        if (score == null) return MasteryLevel.NOT_STARTED;
        if (score >= MASTERED_THRESHOLD) return MasteryLevel.MASTERED;
        if (score >= GAP_THRESHOLD) return MasteryLevel.PROFICIENT;
        if (score >= BEGINNING_UPPER_BOUND) return MasteryLevel.DEVELOPING;
        return MasteryLevel.BEGINNING;
    }

    public static GapPriority priority(double score) {
        return score < 40 ? GapPriority.HIGH : score < 60 ? GapPriority.MEDIUM : GapPriority.LOW;
    }

    public static boolean sufficient(long attempts, long questions) {
        return attempts >= MIN_VALID_ATTEMPTS && questions >= MIN_DISTINCT_QUESTIONS;
    }

    public static List<String> blockers(double score, Double configured, double mastery, boolean sufficient,
            GapStatus gap) {
        List<String> reasons = new ArrayList<>();
        if (score < target(configured)) reasons.add("LOW_ATTEMPT");
        if (mastery < GAP_THRESHOLD) reasons.add("LOW_MASTERY");
        if (!sufficient) reasons.add("INSUFFICIENT_EVIDENCE");
        if (gap != null && gap != GapStatus.RESOLVED) reasons.add("OPEN_GAP");
        return reasons;
    }
}
