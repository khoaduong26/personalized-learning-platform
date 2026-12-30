package com.tlcn.backend.academic.service;

import com.tlcn.backend.academic.dto.LessonActivityRequest;
import com.tlcn.backend.academic.entity.LessonActivity;
import java.util.List;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

@Component
public class LessonActivityCodec {
    private final JsonMapper mapper;

    public LessonActivityCodec(JsonMapper mapper) { this.mapper = mapper; }

    public record Config(List<String> options, Integer correctIndex, Integer answer,
            Integer start, Integer end, List<LessonActivityRequest.Pair> pairs) {}

    public List<LessonActivity> encode(List<LessonActivityRequest> activities) {
        return activities.stream().map(activity -> {
            validate(activity);
            var config = new Config(activity.options(), activity.correctIndex(), activity.answer(),
                    activity.start(), activity.end(), activity.pairs());
            return new LessonActivity(activity.type(), activity.prompt().strip(), activity.hint(),
                    activity.difficulty(), mapper.writeValueAsString(config));
        }).toList();
    }

    public List<LessonActivityRequest> decode(List<LessonActivity> activities) {
        return activities.stream().map(activity -> {
            Config config = mapper.readValue(activity.getConfig(), Config.class);
            return new LessonActivityRequest(activity.getType(), activity.getPrompt(), activity.getHint(),
                    activity.getDifficulty(), config.options(), config.correctIndex(), config.answer(),
                    config.start(), config.end(), config.pairs());
        }).toList();
    }

    private void validate(LessonActivityRequest a) {
        if (a == null || a.type() == null || a.difficulty() == null || a.prompt() == null || a.prompt().isBlank()) {
            throw new AcademicBadRequestException("Hoạt động tương tác thiếu thông tin.");
        }
        boolean valid = switch (a.type()) {
            case CHOICE -> a.options() != null && a.options().size() >= 2 && a.options().size() <= 4
                    && a.options().stream().allMatch(s -> s != null && !s.isBlank())
                    && a.correctIndex() != null && a.correctIndex() >= 0 && a.correctIndex() < a.options().size();
            case NUMBER -> a.answer() != null && a.answer() >= 0 && a.answer() <= 1000;
            case MATCHING -> a.pairs() != null && a.pairs().size() >= 2 && a.pairs().size() <= 6
                    && a.pairs().stream().allMatch(p -> p != null && p.left() != null && !p.left().isBlank()
                            && p.right() != null && !p.right().isBlank())
                    && a.pairs().stream().map(LessonActivityRequest.Pair::right).distinct().count() == a.pairs().size();
            case NUMBER_LINE, ABACUS -> a.start() != null && a.end() != null && a.answer() != null
                    && a.start() >= 0 && a.end() <= 100 && a.end() > a.start()
                    && a.end() - a.start() <= (a.type() == LessonActivityRequest.Type.ABACUS ? 20 : 30)
                    && a.answer() >= a.start() && a.answer() <= a.end();
        };
        if (!valid) throw new AcademicBadRequestException("Cấu hình hoạt động tương tác không hợp lệ.");
    }
}
