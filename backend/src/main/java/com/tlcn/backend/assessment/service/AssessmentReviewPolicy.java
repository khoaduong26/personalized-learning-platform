package com.tlcn.backend.assessment.service;

import com.tlcn.backend.assessment.entity.AssessmentAttempt;
import com.tlcn.backend.assessment.entity.AttemptStatus;
import com.tlcn.backend.assessment.repository.AssessmentAttemptRepository;
import com.tlcn.backend.user.dto.UserSummary;
import com.tlcn.backend.user.entity.Role;
import org.springframework.stereotype.Service;

// Call only after checking access to the attempt itself.
@Service
public class AssessmentReviewPolicy {
    private final AssessmentAttemptRepository attempts;

    public AssessmentReviewPolicy(AssessmentAttemptRepository attempts) {
        this.attempts = attempts;
    }

    public boolean mayReveal(AssessmentAttempt attempt, UserSummary actor) {
        if (attempt == null || actor == null || attempt.getStatus() != AttemptStatus.SUBMITTED) return false;
        if (actor.role() == Role.ADMIN || actor.role() == Role.TEACHER) return true;
        if (actor.role() != Role.STUDENT || !attempt.getStudent().getId().equals(actor.id())) return false;
        if (attempt.getAssessment() == null) return attempt.getLearningStep() != null;
        Integer limit = attempt.getAssessment().getMaxAttempts();
        return limit != null && attempts.countByAssessment_IdAndStudent_IdAndStatus(
                attempt.getAssessment().getId(), actor.id(), AttemptStatus.SUBMITTED) >= limit;
    }
}
