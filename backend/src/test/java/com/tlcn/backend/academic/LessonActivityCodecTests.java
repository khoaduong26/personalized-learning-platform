package com.tlcn.backend.academic;

import com.tlcn.backend.academic.dto.LessonActivityRequest;
import com.tlcn.backend.academic.service.LessonActivityCodec;
import com.tlcn.backend.academic.service.AcademicBadRequestException;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import static com.tlcn.backend.academic.dto.LessonActivityRequest.Difficulty.FOUNDATION;
import static com.tlcn.backend.academic.dto.LessonActivityRequest.Type.*;
import static org.junit.jupiter.api.Assertions.*;

class LessonActivityCodecTests {
    private final LessonActivityCodec codec = new LessonActivityCodec(JsonMapper.builder().build());

    @Test
    void allActivityTypesRoundTrip() {
        var activities = List.of(
            new LessonActivityRequest(CHOICE, "Chọn kết quả", "Thử lại", FOUNDATION,
                List.of("6", "5"), 0, null, null, null, null),
            new LessonActivityRequest(NUMBER, "Điền số", null, FOUNDATION,
                null, null, 6, null, null, null),
            new LessonActivityRequest(MATCHING, "Ghép cặp", null, FOUNDATION,
                null, null, null, null, null, List.of(
                    new LessonActivityRequest.Pair("2 + 2", "4"),
                    new LessonActivityRequest.Pair("3 + 3", "6"))),
            new LessonActivityRequest(NUMBER_LINE, "Chọn số 6", null, FOUNDATION,
                null, null, 6, 0, 10, null),
            new LessonActivityRequest(ABACUS, "Biểu diễn số 6", null, FOUNDATION,
                null, null, 6, 0, 10, null));
        assertEquals(activities, codec.decode(codec.encode(activities)));
    }

    @Test
    void rejectsInvalidCorrectIndexAndVisualRange() {
        var invalidChoice = new LessonActivityRequest(CHOICE, "Chọn", null, FOUNDATION,
            List.of("1", "2"), 2, null, null, null, null);
        var invalidRange = new LessonActivityRequest(ABACUS, "Chọn", null, FOUNDATION,
            null, null, 30, 0, 30, null);
        assertThrows(AcademicBadRequestException.class, () -> codec.encode(List.of(invalidChoice)));
        assertThrows(AcademicBadRequestException.class, () -> codec.encode(List.of(invalidRange)));
    }
}
