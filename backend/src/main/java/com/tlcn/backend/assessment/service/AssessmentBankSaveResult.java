package com.tlcn.backend.assessment.service;

import com.tlcn.backend.assessment.entity.Assessment;
import java.util.List;

public record AssessmentBankSaveResult(Assessment master, List<Assessment> assignments) {
}
