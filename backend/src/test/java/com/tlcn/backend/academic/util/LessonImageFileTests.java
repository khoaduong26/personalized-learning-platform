package com.tlcn.backend.academic.util;

import static org.junit.jupiter.api.Assertions.*;

import com.tlcn.backend.academic.service.AcademicBadRequestException;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

class LessonImageFileTests {
    private byte[] image(String format, int width, int height) throws IOException {
        var image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        var output = new ByteArrayOutputStream();
        assertTrue(ImageIO.write(image, format, output));
        return output.toByteArray();
    }

    @Test
    void acceptsAndReencodesPngAndJpeg() throws IOException {
        for (String format : new String[] {"png", "jpeg"}) {
            String mime = "image/" + format;
            var file = new MockMultipartFile("file", "lesson." + format, mime, image(format, 3, 2));
            var result = LessonImageFile.read(file);
            assertEquals(mime, result.contentType());
            assertTrue(result.bytes().length > 0);
        }
    }

    @Test
    void rejectsMissingOversizedAndUnsupportedFiles() {
        assertThrows(AcademicBadRequestException.class, () -> LessonImageFile.read(null));
        assertThrows(AcademicBadRequestException.class, () -> LessonImageFile.read(
                new MockMultipartFile("file", new byte[0])));
        assertThrows(AcademicBadRequestException.class, () -> LessonImageFile.read(
                new MockMultipartFile("file", "large.png", "image/png", new byte[(int) LessonImageFile.MAX_BYTES + 1])));
        assertThrows(AcademicBadRequestException.class, () -> LessonImageFile.read(
                new MockMultipartFile("file", "file.gif", "image/gif", new byte[] {1, 2, 3})));
        assertThrows(AcademicBadRequestException.class, () -> LessonImageFile.read(
                new MockMultipartFile("file", "broken.png", "image/png", new byte[] {1, 2, 3})));
    }

    @Test
    void rejectsMismatchedMimeAndExcessiveDimensions() throws IOException {
        byte[] png = image("png", 3, 2);
        assertThrows(AcademicBadRequestException.class, () -> LessonImageFile.read(
                new MockMultipartFile("file", "wrong.jpg", "image/jpeg", png)));
        byte[] wide = image("png", 4097, 1);
        assertThrows(AcademicBadRequestException.class, () -> LessonImageFile.read(
                new MockMultipartFile("file", "wide.png", "image/png", wide)));
    }
}
