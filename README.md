# TLCN — Nền tảng học tập cá nhân hóa

Ứng dụng web hỗ trợ giáo viên đánh giá năng lực và đề xuất nội dung học tập phù hợp cho từng học sinh tiểu học, tập trung vào **môn Toán lớp 2**.

Dự án hướng đến một quá trình học có sự đồng hành của giáo viên: từ đánh giá kiến thức, nhận biết phần học sinh cần củng cố đến đề xuất lộ trình và luyện tập theo năng lực.

## 1. Mục tiêu và đối tượng sử dụng

### Mục tiêu

- Giúp học sinh học theo nhịp độ riêng, củng cố kiến thức còn yếu và theo dõi sự tiến bộ.
- Hỗ trợ giáo viên nhận biết năng lực của từng em dựa trên kết quả học tập.
- Đề xuất lộ trình và bài tập phù hợp với những kiến thức học sinh cần luyện thêm.
- Giữ vai trò kiểm soát của giáo viên: bài tập do AI đề xuất cần được giáo viên duyệt trước khi giao.

### Đối tượng sử dụng

| Đối tượng | Vai trò trong ứng dụng |
| --- | --- |
| Học sinh | Làm bài kiểm tra, luyện tập và theo dõi kết quả học tập. Giao diện ưu tiên câu chữ dễ hiểu, nút dễ bấm và phản hồi khích lệ. |
| Giáo viên | Quản lý lớp, đánh giá học sinh, xem năng lực và duyệt bài tập được đề xuất. |
| Quản trị viên | Quản lý tài khoản, vai trò và dữ liệu học thuật theo quyền được cấp. |

## Chạy ở môi trường phát triển

### Yêu cầu

- Java 21 và Maven.
- Node.js/npm tương thích với phiên bản Vite trong `frontend/package.json`.
- MySQL đang chạy và một database rỗng, ví dụ `tlcn_db`.

### Cấu hình backend

Từ thư mục `backend`, nếu chưa có `.env`, tạo file đó từ `.env.example` rồi cập nhật thông tin MySQL. `.env` bị loại khỏi Git; không đưa thông tin đăng nhập hoặc khóa dịch vụ vào README hay commit.

Các biến cấu hình chính gồm `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `DB_DDL_AUTO`, `FRONTEND_URL`, `JWT_SECRET` và các biến email/Cloudinary/Google OAuth khi cần bật các tích hợp đó. Khi chưa có cấu hình Cloudinary, chức năng tải ảnh đại diện trả thông báo dịch vụ chưa khả dụng; backend vẫn có thể khởi động.

Backend kết nối Redis tại `REDIS_HOST`/`REDIS_PORT` (mặc định `localhost:6379`). Dữ liệu chủ đề và bài học được cache 10 phút, tự đổi phiên bản cache khi nội dung chương trình thay đổi; nếu Redis ngừng hoạt động, các lần đọc sẽ tiếp tục trực tiếp từ MySQL. Sinh bài tập AI bị giới hạn mặc định 5 yêu cầu mỗi phút cho mỗi tài khoản qua Redis; cấu hình bằng `REDIS_AI_GENERATION_LIMIT` và `REDIS_AI_GENERATION_WINDOW`. Nếu Redis không sẵn sàng, chức năng sinh bài tập AI trả lỗi dịch vụ tạm thời để không bỏ qua giới hạn. Có thể đặt `REDIS_PASSWORD` nếu server yêu cầu mật khẩu.

### Sinh bài tập

`POST /api/exercises/steps/{stepId}/generate` tạo câu hỏi trắc nghiệm Toán lớp 2 bằng Gemini hoặc DeepSeek. Cấu hình `APP_EXERCISE_GENERATOR_PROVIDER=gemini|deepseek` cùng khóa và model tương ứng trong môi trường backend (`GEMINI_API_KEY`/`GEMINI_MODEL` hoặc `DEEPSEEK_API_KEY`/`DEEPSEEK_MODEL`). Mặc định vẫn là Gemini. Khi Gemini hết hạn mức/quá tải/lỗi kết nối, backend có thể tự chuyển sang DeepSeek nếu `APP_AI_FALLBACK_PROVIDER=deepseek` (mặc định) và `DEEPSEEK_API_KEY` đã cấu hình. Không đưa khóa thật vào Git hoặc frontend. Mọi bài tập do AI sinh đều ở trạng thái `PENDING` để giáo viên rà soát và duyệt; kết quả model phải qua validation backend.

Nếu AI không khả dụng, giáo viên có thể tự soạn câu trắc nghiệm, điền khuyết hoặc trả lời ngắn ngay trên từng bước của lộ trình. Bài thủ công được liên kết đúng với bài học của bước, duyệt tự động khi lưu và xuất hiện ngay trong lộ trình của học sinh. Bài AI vẫn chờ giáo viên duyệt.

Trang **Duyệt bài tập** nhóm hàng chờ theo học sinh; giáo viên chọn hồ sơ cần xử lý rồi duyệt riêng các bài của em đó. API hàng chờ trả kèm mã và tên học sinh từ lộ trình liên kết; giáo viên chỉ nhận bài của học sinh trong lớp mình phụ trách.

Backend luôn tạo lộ trình theo quy tắc ưu tiên của khoảng trống kiến thức. Gemini hoặc DeepSeek chỉ đề xuất thứ tự trong cùng một mức ưu tiên; backend từ chối đề xuất thiếu/trùng bước hoặc đảo thứ tự ưu tiên. Nếu AI lỗi hoặc đề xuất không hợp lệ, backend vẫn lưu lộ trình theo thứ tự xác định: mức ưu tiên, thời điểm phát hiện, rồi mã bài học. Cấu hình provider bằng `APP_LEARNING_PATH_GENERATOR_PROVIDER=gemini|deepseek`; Gemini có thể fallback qua DeepSeek theo `APP_AI_FALLBACK_PROVIDER` nếu khóa DeepSeek đã cấu hình. DeepSeek dùng `https://api.deepseek.com/chat/completions`, model mặc định `deepseek-flash`.

### Thông báo realtime

Frontend mở kết nối WebSocket đã xác thực tại `/ws/notifications` bằng cookie đăng nhập. Chuông thông báo hiển thị sự kiện realtime trong phiên hiện tại và tự kết nối lại khi mạng gián đoạn. Giáo viên được báo khi lộ trình mới được tạo hoặc bài AI đang chờ duyệt; học sinh được báo khi có lộ trình mới hoặc bài tập được giáo viên duyệt. Thông báo hiện được giữ trong bộ nhớ giao diện, không lưu thành lịch sử trên database. Vite proxy `/ws` tới backend cùng với các API.

### Xem bài làm của học sinh

Trong **Hồ sơ năng lực** của từng học sinh, giáo viên có thể mở từng câu trả lời sai để xem nội dung câu hỏi, câu trả lời của học sinh, đáp án đúng, điểm câu hỏi và lời giải (nếu có). Quyền xem vẫn được giới hạn theo lớp mà giáo viên quản lý.

### Quản lý ngân hàng câu hỏi

Admin quản lý câu hỏi thuộc chương trình chung; giáo viên quản lý câu hỏi thuộc chương trình riêng của mình. Ngân hàng hỗ trợ xem, thêm, sửa và xóa câu hỏi theo bài học. API quản lý gồm `GET /api/assessments/questions?lessonId=...`, `GET /api/assessments/questions/{id}/editor`, `PUT /api/assessments/questions/{id}` và `DELETE /api/assessments/questions/{id}`. Xóa sẽ ẩn câu hỏi khỏi ngân hàng. Nếu sửa câu đã được gắn vào đề hoặc có bài làm, backend tạo phiên bản ngân hàng mới và giữ nguyên phiên bản cũ trong đề/bài làm.

### Dashboard quản trị

Admin mở `/admin` để xem số lượng tài khoản theo vai trò, lớp học, học sinh đã xếp lớp, bài tập chờ duyệt và tài khoản chờ xác minh. Dashboard dùng các API quản lý hiện có; quyền truy cập được kiểm tra theo phiên đăng nhập và vai trò `ADMIN`.

Giáo viên xóa lớp trong trang **Lớp học** bằng thao tác **Xóa lớp**; API `DELETE /api/classrooms/{id}` chỉ cho phép admin hoặc giáo viên phụ trách. Xóa lớp gỡ thành viên khỏi lớp. Các bản kiểm tra được tạo riêng cho lớp đó bị ẩn khỏi danh sách giao bài; đề gốc vẫn nằm trong kho, còn bài làm/kết quả và lộ trình cũ được giữ.

Giáo viên xem danh sách và thông tin học sinh trong lớp nhưng không được sửa hồ sơ tài khoản học sinh. API `PATCH /api/students/{id}` chỉ dành cho admin; học sinh vẫn tự cập nhật hồ sơ của mình qua `/api/users/me`.

Mỗi bài kiểm tra có một đề gốc trong kho. `POST /api/assessments/bank` lưu đề gốc và tạo bản nháp riêng cho từng lớp đã chọn; `POST /api/assessments/{id}/copies` tạo thêm bản giao từ đề gốc. Trường `maxAttempts` giới hạn số lượt bắt đầu làm bài cho từng học sinh; để `null` thì không giới hạn. Bản giao cho lớp kế thừa giới hạn từ đề gốc. Nếu học sinh đã có lượt đang làm, mở lại bài sẽ tiếp tục lượt đó. Chỉ bản riêng được công bố cho học sinh. Giáo viên xem nội dung đề tại `/assessments/{id}` (API `GET /api/assessments/{id}`). Xóa lớp sẽ ẩn bản giao tương ứng khỏi kho hiển thị, không xóa đề gốc hoặc lịch sử làm bài. Giáo viên có thể xóa đề gốc chưa gắn lớp khỏi kho bằng `DELETE /api/assessments/{id}`; các bản đã giao được tách thành đề độc lập và kết quả làm bài được giữ.

### Xóa chương trình học

Xóa một chương trình sẽ xóa các chủ đề và bài học con trong cùng giao dịch; xóa một chủ đề sẽ xóa các bài học con. Câu hỏi ngân hàng chưa được đưa vào bài kiểm tra và chưa có lượt làm sẽ được xóa cùng bài học. Backend từ chối nếu bài học còn được tham chiếu bởi đề/lượt làm, lộ trình hoặc dữ liệu tiến độ để bảo toàn lịch sử học tập. Vì vậy không còn lớp hay đề đang hiển thị vẫn chưa đủ để xóa nếu database còn lộ trình hoặc tiến độ cũ; cần xem thông báo xung đột cụ thể trước khi xử lý dữ liệu lịch sử.

Khi giáo viên lưu một chương trình chung thành bản riêng, backend sao chép cả chủ đề, bài học và câu hỏi thuộc từng bài học, gồm lựa chọn/đáp án và lời giải. Các câu hỏi trong bản riêng là bản độc lập gắn với bài học mới.

### Nội dung ôn tập và hình minh họa bài học

Admin có thể bổ sung nội dung chi tiết cho bài học chung; giáo viên bổ sung trong chương trình riêng của mình. Nội dung có thể chia thành nhiều mục nhỏ, đặt tiêu đề, chỉnh nội dung và sắp xếp thứ tự; bài học cũ được giữ nguyên và chuyển thành mục để tiếp tục sửa. Nội dung hiển thị ở trang **Học lại chương trình** của học sinh và liên kết **Ôn lại bài học** trong lộ trình. Bài học hỗ trợ tối đa 8 ảnh JPEG/PNG, mỗi ảnh tối đa 2 MB; có thể chỉnh ảnh nằm trước/sau phần kiến thức, căn trái/giữa/phải và chọn kích thước. Ảnh được lưu trên Cloudinary bằng cấu hình `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`; Hibernate tạo bảng `lesson_images` khi backend khởi động lại.

Giáo viên chọn các chương trình riêng ngay khi tạo lớp và có thể đổi trong **Sửa lớp** hoặc trang **Chương trình học**. Chương trình chung phải được lưu thành bản riêng trước; backend chỉ cho phép gán chương trình thuộc giáo viên đó cho lớp do họ phụ trách. Học sinh xem chương trình theo từng lớp; chỉ các chương trình riêng được giao cho lớp mình tham gia mới xuất hiện. Kiểm tra quyền cũng được áp dụng khi gọi API chủ đề và bài học. Tư cách thành viên gồm lớp chính và các lớp bổ sung. Bảng `classroom_subject_assignments` được Hibernate tạo/cập nhật khi backend khởi động.

Từ danh sách bài học, giáo viên/admin mở **Xem** để đọc trước nội dung trên trang riêng rồi chọn **Chỉnh sửa bài học** để sửa ngay tại đó. Trang chi tiết có mục lục bên trái, liệt kê các chủ đề và bài học thuộc cùng chương trình; chọn bài học để chuyển tới nội dung tương ứng. Quyền sửa vẫn theo phạm vi chương trình: admin sửa chương trình chung, giáo viên sửa chương trình riêng của mình.

Tạo database trước khi chạy, ví dụ:

```sql
CREATE DATABASE tlcn_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Mở terminal tại `backend` và chạy:

```powershell
mvn spring-boot:run
```

### Chạy frontend

Mở terminal khác tại `frontend`:

```powershell
npm ci
npm run dev
```

Mở địa chỉ Vite hiển thị trong terminal (mặc định `http://localhost:5173`). Các request `/api`, `/oauth2`, `/login/oauth2` và kết nối WebSocket `/ws` được Vite chuyển tiếp tới backend ở `http://localhost:8080`.

### Kiểm tra

Tại `frontend`:

```powershell
npm test
npm run lint
npm run build
```

Tại `backend`:

```powershell
mvn test
```

Backend test dùng H2 trong bộ nhớ qua profile `test`, không cần MySQL. Nếu môi trường Maven cần cấu hình cache riêng, dùng Maven settings phù hợp trên máy đó; không thêm đường dẫn cache cá nhân vào cấu hình dự án.

## Kịch bản demo

Seeder chỉ thêm dữ liệu tổng hợp khi bật đồng thời profile `demo` và `app.demo-seed.enabled=true`. Chỉ chạy trên database phát triển, không dùng database production hoặc nơi có dữ liệu học sinh thật. Từ thư mục `backend`, chạy trong PowerShell:

```powershell
$env:SPRING_PROFILES_ACTIVE = 'demo'
$env:APP_DEMO_SEED_ENABLED = 'true'
.\mvnw.cmd spring-boot:run
```

Tài khoản demo dùng mật khẩu `Demo123!`: quản trị viên `admin.demo@example.test`, giáo viên `teacher.demo@example.test`, học sinh `student.an@example.test` và `student.binh@example.test`. Khi tài khoản giáo viên demo đã tồn tại, seeder vẫn tạo Admin demo nếu còn thiếu rồi bỏ qua các dữ liệu seed khác; seeder không xóa hoặc ghi đè dữ liệu có sẵn. Bỏ hai biến bật demo trước lần chạy bình thường tiếp theo.

1. Đăng nhập bằng tài khoản giáo viên demo, mở lớp để xem hồ sơ năng lực/lộ trình của học sinh.
2. Mở **Kiểm tra và đánh giá** để xem bài đã giao, lịch sử và kết quả.
3. Mở **Duyệt bài tập** để kiểm tra nội dung/đáp án, chỉnh sửa, từ chối hoặc duyệt bài đang chờ.
4. Đăng nhập bằng tài khoản học sinh demo, làm bài kiểm tra hoặc bài tập đã duyệt, nộp bài và xem kết quả.
5. Quay lại tài khoản giáo viên để đối chiếu cập nhật năng lực, khoảng trống kiến thức và tiến độ lộ trình.
