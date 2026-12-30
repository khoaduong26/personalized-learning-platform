package com.tlcn.backend.academic.controller;

import com.tlcn.backend.academic.dto.LessonRequest;
import com.tlcn.backend.academic.dto.LessonResponse;
import com.tlcn.backend.academic.dto.ActivitySuggestionRequest;
import com.tlcn.backend.academic.dto.LessonActivityRequest;
import com.tlcn.backend.academic.service.LessonService;
import com.tlcn.backend.user.dto.UserSummary;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/lessons")
public class LessonController {
    private final LessonService service;

    public LessonController(LessonService service) {
        this.service = service;
    }

    @GetMapping
    public List<LessonResponse> list(@RequestParam Long topicId, @AuthenticationPrincipal UserSummary actor) {
        return service.byTopic(topicId, actor);
    }

    @GetMapping("/{id}")
    public LessonResponse get(@PathVariable Long id, @RequestParam(required = false) Long stepId,
            @AuthenticationPrincipal UserSummary actor) {
        return stepId == null ? service.get(id, actor) : service.getForStep(id, stepId, actor);
    }

    @PostMapping(value = "/{id}/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public java.util.Map<String, String> uploadImage(@PathVariable Long id, @RequestPart("file") MultipartFile file,
            @AuthenticationPrincipal UserSummary actor) {
        return java.util.Map.of("url", service.uploadImage(id, file, actor));
    }

    @PostMapping("/{id}/activity-suggestion")
    public LessonActivityRequest suggestActivity(@PathVariable Long id,
            @Valid @RequestBody ActivitySuggestionRequest request, @AuthenticationPrincipal UserSummary actor) {
        return service.suggestActivity(id, request, actor);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public LessonResponse create(@Valid @RequestBody LessonRequest request,
            @AuthenticationPrincipal UserSummary actor) {
        return service.create(request, actor);
    }

    @PutMapping("/{id}")
    public LessonResponse update(@PathVariable Long id, @Valid @RequestBody LessonRequest request,
            @AuthenticationPrincipal UserSummary actor) {
        return service.update(id, request, actor);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id, @AuthenticationPrincipal UserSummary actor) {
        service.delete(id, actor);
    }
}
