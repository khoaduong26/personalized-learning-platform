# Hoạt động tương tác trong bài học

## Cách sử dụng

1. Admin mở **Chương trình học**, bấm thẻ chương trình chung, chọn thẻ bài học trong từng chủ đề rồi chỉnh sửa và thêm hoạt động tương tác.
2. Giáo viên lưu bản riêng của chương trình, chỉnh sửa hoạt động trong bản riêng và giao chương trình cho lớp theo luồng hiện có.
3. Học sinh mở bài học trong chương trình hoặc từ bước lộ trình. Các hoạt động xuất hiện sau nội dung bài học.
4. Trong lộ trình, hệ thống ưu tiên nhóm hoạt động theo mức thành thạo của học sinh trong lớp. Khi chưa có nhóm tương ứng, hệ thống hiển thị các hoạt động đã biên soạn.

Giáo viên có thể mở thẻ chương trình chung để xem và lưu bản riêng. Học sinh chọn lớp, mở thẻ chương trình được giao rồi chọn thẻ bài học trong chủ đề. Nút **Tất cả chương trình** đưa người dùng về danh sách thẻ.

## Mẫu hoạt động

| Mẫu | Cấu hình | Ví dụ |
| --- | --- | --- |
| Chọn đáp án | 2–4 lựa chọn và vị trí đáp án đúng | 8 + 5 bằng bao nhiêu? |
| Điền số | Một số nguyên từ 0 đến 1000 | 9 + □ = 15 |
| Ghép cặp | 2–6 cặp, vế phải khác nhau | Ghép phép tính với kết quả |
| Trục số | Điểm đầu, điểm cuối và vị trí đúng | Bắt đầu ở 7, di chuyển đến 11 |
| Bàn tính | Khoảng biểu diễn và số cần chọn | Biểu diễn 13 bằng các hạt |

Trục số hỗ trợ khoảng tối đa 30 đơn vị, bàn tính tối đa 20 đơn vị. Mỗi bài có tối đa 20 hoạt động. Giáo viên và admin có thể đổi thứ tự, sửa và xóa hoạt động. Các mức gồm Củng cố, Đang phát triển và Thử thách.

Trong trang chỉnh sửa bài học đã lưu, nút **Gợi ý bằng AI** tạo một bản nháp theo mẫu và mức được chọn. Người biên soạn cần kiểm tra đáp án, chỉnh sửa nếu cần và lưu bài học. Tính năng dùng kết nối DeepSeek và Redis giới hạn lượt gọi đã có trong dự án. Nếu chưa cấu hình, có thể soạn thủ công. Chỉ tên, mô tả và một phần nội dung bài học được gửi tới AI, không gửi hồ sơ học sinh.

## API và lưu trữ

- `POST /api/lessons` và `PUT /api/lessons/{id}` nhận thêm `activities`. Khi cập nhật, bỏ trường này sẽ giữ hoạt động cũ, gửi danh sách rỗng sẽ xóa chúng.
- `GET /api/lessons/{id}` trả về hoạt động theo thứ tự biên soạn. Khi dùng `?stepId=...` cho học sinh, backend kiểm tra quyền với lớp và bước rồi chọn mức phù hợp.
- `POST /api/lessons/{id}/activity-suggestion` nhận `type` và `difficulty`, trả về một bản nháp chưa lưu. Chỉ người có quyền chỉnh sửa bài học được gọi.
- Hoạt động được lưu trong bảng `lesson_activities` và sao chép khi giáo viên lưu chương trình riêng. Với `DB_DDL_AUTO=validate`, áp dụng migration `V4__lesson_activities.sql` trước khi chạy. Flyway mặc định đang tắt trong cấu hình dự án.

Ví dụ một phần payload bài học

```json
{
  "activities": [{
    "type": "NUMBER",
    "difficulty": "FOUNDATION",
    "prompt": "9 + bao nhiêu bằng 15?",
    "hint": "Em thử đếm tiếp từ 9 đến 15 nhé.",
    "answer": 6
  }]
}
```

Hoạt động cung cấp phản hồi luyện nhanh trên trình duyệt và cho phép thử lại. Đáp án được gửi cùng cấu hình để hỗ trợ phản hồi tức thì. Kết quả này không được dùng để tính điểm, cập nhật năng lực hay mở khóa bước học. Các bài tập được giáo viên duyệt tiếp tục sử dụng luồng nộp bài và chấm điểm hiện có.
