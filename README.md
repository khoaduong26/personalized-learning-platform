# EduLearn — Nền tảng học tập cá nhân hóa môn Toán lớp 2

EduLearn là đề tài tiểu luận chuyên ngành xây dựng ứng dụng web hỗ trợ học sinh tiểu học học Toán theo năng lực. Giáo viên giao bài đánh giá, theo dõi kết quả theo từng bài học và lập lộ trình củng cố kiến thức. Học sinh học theo lộ trình, làm bài luyện tập và xem lại đáp án, lời giải sau khi nộp.

Repository chứa cả **frontend React** và **backend Spring Boot**. MySQL, Redis và các dịch vụ tích hợp chạy riêng.

## Mục lục

- [Chức năng chính](#chức-năng-chính)
- [Công nghệ](#công-nghệ)
- [Yêu cầu môi trường](#yêu-cầu-môi-trường)
- [Cài đặt và chạy local](#cài-đặt-và-chạy-local)
- [Cấu hình môi trường](#cấu-hình-môi-trường)
- [Chạy thử với dữ liệu demo](#chạy-thử-với-dữ-liệu-demo)
- [Chạy bằng Docker](#chạy-bằng-docker)
- [Build và triển khai](#build-và-triển-khai)
- [Kiểm thử](#kiểm-thử)
- [CI](#ci)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Quy ước phát triển](#quy-ước-phát-triển)
- [Xử lý lỗi thường gặp](#xử-lý-lỗi-thường-gặp)

## Chức năng chính

| Vai trò       | Chức năng chính                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------- |
| Học sinh      | Xem chương trình được giao, làm bài kiểm tra, luyện tập theo lộ trình và theo dõi kết quả.              |
| Giáo viên     | Quản lý lớp, tạo chương trình riêng, soạn và giao đề, theo dõi năng lực, lập lộ trình và duyệt bài tập. |
| Quản trị viên | Quản lý tài khoản, lớp học, chương trình chung và ngân hàng câu hỏi thuộc chương trình chung.           |

Luồng học chính đi từ **đánh giá → xác định kiến thức cần củng cố → lập lộ trình → luyện tập → cập nhật tiến độ**. Backend chấm điểm theo đáp án và xếp lộ trình dựa trên mức độ ưu tiên của các khoảng trống kiến thức. Bài tập do AI sinh phải được giáo viên duyệt trước khi giao. Giáo viên cũng có thể tự soạn bài cho từng bước.

Khi mở bài học từ lộ trình, frontend gọi `GET /api/lessons/{id}?stepId={stepId}`. Backend kiểm tra bước thuộc lộ trình của học sinh, học sinh còn thuộc lớp và bài học khớp với bước đó. Liên kết này không cấp quyền xem toàn bộ chương trình riêng của giáo viên.

## Công nghệ

| Thành phần              | Công nghệ và vai trò                                                                                                                            |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend                | React 19, JavaScript/JSX, React Router 7, Vite 8, Tailwind CSS 4 và CSS theo tính năng.                                                         |
| Backend                 | Java 21, Spring Boot 4.1.1, Spring MVC, Spring Security, Spring Data JPA/Hibernate và Maven Wrapper.                                            |
| Dữ liệu                 | MySQL lưu dữ liệu nghiệp vụ. Redis cache học liệu và giới hạn tần suất sinh bài AI. Flyway chạy migration khi được bật.                         |
| Xác thực và lưu trữ ảnh | JWT qua cookie HttpOnly, SMTP cho OTP và đặt lại mật khẩu, Google OAuth 2.0 tùy cấu hình, Cloudinary cho ảnh đại diện và ảnh bài học.           |
| AI và thông báo         | Gemini hoặc DeepSeek hỗ trợ sinh câu hỏi và đề xuất thứ tự các bước trong cùng mức ưu tiên. Spring WebSocket gửi thông báo theo thời gian thực. |
| Kiểm thử và CI          | Node test runner và Vite SSR cho frontend, Spring Boot Test và H2 cho backend, GitHub Actions chạy kiểm thử và build.                           |

## Yêu cầu môi trường

- Git, JDK 21 và Node.js 24 kèm npm. Maven Wrapper tải và sử dụng bản Maven đã cấu hình.
- MySQL đang chạy. Redis cần cho chức năng sinh bài tập AI và được dùng để cache học liệu.
- SMTP, Google OAuth, Cloudinary và khóa AI chỉ cần khi muốn chạy các tích hợp tương ứng.

## Cài đặt và chạy local

### 1. Tải mã nguồn

```powershell
git clone https://github.com/khoaduong26/personalized-learning-platform.git
cd personalized-learning-platform
```

### 2. Tạo cơ sở dữ liệu

Chạy SQL dưới đây trong MySQL. Tài khoản ứng dụng cần quyền đọc, ghi và tạo/cập nhật bảng trong cơ sở dữ liệu này.

```sql
CREATE DATABASE IF NOT EXISTS tlcn_db
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### Nâng cấp cơ sở dữ liệu đang có

Trước khi chạy backend phiên bản có hồ sơ theo lớp, hãy sao lưu MySQL và áp dụng một lần
[`V3__scope_learning_data_by_classroom.sql`](backend/src/main/resources/db/migration/V3__scope_learning_data_by_classroom.sql)
trên cơ sở dữ liệu hiện có. Tệp này thêm lớp vào lượt làm bài, hồ sơ và khoảng trống kiến thức,
đồng thời thay khóa duy nhất của hồ sơ. Cấu hình mặc định tắt Flyway, nên `ddl-auto=update` không thay thế bước này.
Chỉ áp dụng cho cơ sở dữ liệu chưa có các cột của V3. Hồ sơ cũ có lịch sử không xác định được
một lớp duy nhất được giữ lại và không hiển thị cho giáo viên. Có thể xem chúng bằng tài khoản học sinh hoặc quản trị viên.

Kết quả bài kiểm tra hiển thị điểm sau khi nộp. Đáp án và lời giải hiển thị cho học sinh khi
đã dùng hết số lượt được phép. Bài không giới hạn lượt giữ kín đáp án. Bài luyện tập theo lộ trình
vẫn hiển thị đáp án sau khi nộp. Câu trả lời trong bài kiểm tra được lưu tạm khi học sinh thay đổi nội dung.

### 3. Cấu hình và chạy backend

Trong PowerShell tại thư mục gốc, tạo `backend/.env` từ tệp mẫu rồi điền thông tin MySQL theo mục [Cấu hình môi trường](#cấu-hình-môi-trường).

```powershell
cd backend
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Từ `backend/`, chạy:

```powershell
.\mvnw.cmd spring-boot:run
```

Trên macOS/Linux, dùng `bash ./mvnw spring-boot:run`. Backend mặc định nghe ở cổng `8080`. Nếu Redis gián đoạn, backend vẫn đọc học liệu từ MySQL, còn sinh bài AI tạm dừng vì không thể áp dụng giới hạn tần suất.

### 4. Cài và chạy frontend

Mở terminal khác tại thư mục gốc.

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Trên macOS/Linux, dùng `npm` thay cho `npm.cmd`. Mở [EduLearn trên localhost](http://localhost:5173). Vite chuyển tiếp `/api`, `/oauth2`, `/login/oauth2` và `/ws` tới backend. Nếu backend chạy ở địa chỉ khác, đặt `VITE_API_TARGET` trong `frontend/.env.local` rồi khởi động lại Vite.

## Cấu hình môi trường

| Biến                                                                      | Cấu hình khi chạy local                                                                                                                                      |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`                                    | Dùng tài khoản MySQL của máy. URL mẫu là `jdbc:mysql://localhost:3306/tlcn_db`.                                                                              |
| `FRONTEND_URL`                                                            | Mặc định `http://localhost:5173`. Cập nhật khi đổi host hoặc cổng frontend.                                                                                  |
| `DB_DDL_AUTO`                                                             | Mặc định `update` để Hibernate tạo/cập nhật bảng. Flyway mặc định tắt.                                                                                       |
| `JWT_SECRET`, `PASSWORD_RESET_SECRET`                                     | Có thể để trống khi phát triển để dùng khóa tạm theo lần khởi động. Khi triển khai, đặt hai khóa Base64 riêng, mỗi khóa mã hóa ít nhất 32 byte ngẫu nhiên.   |
| `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`                              | Mặc định `localhost:6379`. Điền mật khẩu nếu máy chủ Redis yêu cầu.                                                                                          |
| `MAIL_*`, `CLOUDINARY_*`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`      | Điền theo tích hợp cần dùng. Google OAuth cần bật profile Spring `google`.                                                                                   |
| `APP_EXERCISE_GENERATOR_PROVIDER`, `APP_LEARNING_PATH_GENERATOR_PROVIDER` | Chọn `gemini` hoặc `deepseek` và điền `GEMINI_API_KEY` hoặc `DEEPSEEK_API_KEY` tương ứng. Dùng `APP_AI_FALLBACK_PROVIDER` để cấu hình nhà cung cấp dự phòng. |

Xem cấu hình đầy đủ trong [backend/.env.example](backend/.env.example). Giữ mật khẩu và khóa thật trong môi trường chạy.

Các khóa SMTP, Cloudinary, OAuth và AI thuộc backend. Biến `VITE_API_TARGET` chỉ cấu hình đích proxy Vite khi phát triển.

## Chạy thử với dữ liệu demo

### Xem giao diện bằng dữ liệu mô phỏng

Chỉ cần chạy frontend, mở [trang đăng nhập demo](http://localhost:5173/login?mock=1) rồi chọn vai trò trong mục **Tài khoản demo**. Chế độ này dùng dữ liệu mẫu trong `frontend/tests/fixtures/` và chạy độc lập với backend, MySQL, Redis và các dịch vụ bên ngoài.

### Chạy luồng có backend

Dùng cơ sở dữ liệu phát triển dành riêng cho demo. Từ `backend/`, khởi động backend với cấu hình sau:

```powershell
$env:SPRING_PROFILES_ACTIVE = 'demo'
$env:APP_DEMO_SEED_ENABLED = 'true'
.\mvnw.cmd spring-boot:run
```

Mở [trang đăng nhập](http://localhost:5173/login) trong một tab mới dùng phiên duyệt riêng, để trạng thái demo giao diện không ảnh hưởng bài thử với backend. Tài khoản do seeder tạo dùng chung mật khẩu `Demo123!`.

| Vai trò       | Tài khoản demo                                         |
| ------------- | ------------------------------------------------------ |
| Quản trị viên | `admin.demo@example.test`                              |
| Giáo viên     | `teacher.demo@example.test`                            |
| Học sinh      | `student.an@example.test`, `student.binh@example.test` |

Đăng nhập vai trò giáo viên để mở lớp, xem đề và duyệt bài tập, sau đó dùng tài khoản học sinh để làm bài và xem kết quả. Dùng terminal mới hoặc bỏ hai biến bật demo khi quay lại chế độ thường.

## Chạy bằng Docker

Ví dụ dưới đây dùng Docker Desktop với MySQL và Redis trên máy host. Từ [mẫu cấu hình backend](backend/.env.example), chuẩn bị tệp môi trường dành cho container ở ngoài repo. Đặt `DB_URL=jdbc:mysql://host.docker.internal:3306/tlcn_db`, `REDIS_HOST=host.docker.internal` và `FRONTEND_URL=http://localhost:5173`. Nếu MySQL hoặc Redis chạy trong Docker, dùng địa chỉ hoặc tên dịch vụ mà container backend truy cập được.

Chạy tại thư mục gốc. Đổi đường dẫn sau `--env-file` thành đường dẫn tệp vừa chuẩn bị.

```powershell
docker network create edulearn
docker build -t edulearn-backend ./backend
docker build -t edulearn-frontend ./frontend
docker run -d --name edulearn-backend --network edulearn --env-file ../edulearn-backend.env edulearn-backend
docker run -d --name edulearn-frontend --network edulearn -p 127.0.0.1:5173:8080 -e BACKEND_HOST=edulearn-backend edulearn-frontend
```

Mở [EduLearn trên localhost](http://localhost:5173). Để chạy đồng thời với Vite, đổi cổng host và cập nhật `FRONTEND_URL` tương ứng. `BACKEND_HOST` chỉ gồm hostname vì Caddy tự nối cổng `8080`. Xem [Dockerfile frontend](frontend/Dockerfile), [Dockerfile backend](backend/Dockerfile) và [Caddyfile](frontend/Caddyfile).

## Build và triển khai

| Thành phần | Lệnh từ thư mục tương ứng           | Sản phẩm                    |
| ---------- | ----------------------------------- | --------------------------- |
| Frontend   | `npm.cmd ci` và `npm.cmd run build` | `frontend/dist/`            |
| Backend    | `.\mvnw.cmd clean package`          | JAR trong `backend/target/` |

- **Frontend.** Phục vụ `dist/` bằng Caddy hoặc web server có SPA fallback về `index.html`. Chuyển tiếp `/api`, `/oauth2`, `/login/oauth2` và `/ws` đến backend.
- **Backend.** Đặt cấu hình cơ sở dữ liệu, URL frontend và khóa dịch vụ trong môi trường chạy. Bật `SESSION_COOKIE_SECURE=true` khi phục vụ qua HTTPS.
- **Cloudinary.** Đặt `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` và `CLOUDINARY_API_SECRET` trên dịch vụ **backend production**. Docker loại `.env` khỏi image. Redeploy hoặc tạo lại container backend sau khi thay đổi biến.

## Kiểm thử

| Phạm vi          | Thư mục     | Lệnh                       |
| ---------------- | ----------- | -------------------------- |
| Test frontend    | `frontend/` | `npm.cmd test`             |
| Lint frontend    | `frontend/` | `npm.cmd run lint`         |
| Build frontend   | `frontend/` | `npm.cmd run build`        |
| Test backend     | `backend/`  | `.\mvnw.cmd test`          |
| Đóng gói backend | `backend/`  | `.\mvnw.cmd clean package` |

Trên macOS/Linux, dùng `npm` và `bash ./mvnw`. Backend test dùng H2 trong bộ nhớ qua profile `test`.

## Chỉnh sửa hoạt động tương tác trong Admin

Trong **Admin → Chương trình học**, mở chương trình và chọn **Sửa hoạt động** trên thẻ bài học. Admin có thể sửa câu hỏi, đáp án, gợi ý, mức độ, thêm hoặc xóa hoạt động. Chọn **Lưu bài học** để cập nhật dữ liệu qua API. Giáo viên chỉnh sửa tương tự trên bản chương trình riêng của mình.

Hoạt động đã lưu nằm trong từng bài học. Giáo viên lưu bản riêng của chương trình để nhận bản sao hoạt động. Bản riêng đã tạo trước đó không tự đồng bộ.

## CI

[Workflow CI](.github/workflows/ci.yml) chạy khi push lên `main` hoặc khi mở, mở lại hay cập nhật mã trong pull request vào `develop` hoặc `main`.

CI kiểm thử và build cả backend lẫn frontend, lưu JAR và bản build frontend dưới dạng artifact, kiểm tra Flyway trên MySQL và build hai Docker image. CI thất bại nếu ESLint báo lỗi hoặc cảnh báo, Gitleaks phát hiện secret, hoặc Trivy hay npm audit phát hiện lỗ hổng mức High hoặc Critical.

## Cấu trúc thư mục

EduLearn theo mô hình client–server. React gọi REST API để tải dữ liệu và gửi thao tác, đồng thời nhận sự kiện qua WebSocket. Backend chia theo mô-đun nghiệp vụ và phân lớp **Controller → Service → Repository**. Controller tiếp nhận yêu cầu, service xử lý nghiệp vụ, repository truy cập MySQL qua JPA. DTO định nghĩa dữ liệu trao đổi qua API.

```text
.
├── frontend/
│   ├── public/                  # Tài nguyên tĩnh
│   ├── src/
│   │   ├── app/                 # Định tuyến, layout và provider
│   │   ├── features/            # Trang, component, CSS và API theo tính năng
│   │   ├── shared/              # Component, tiện ích và dịch vụ dùng chung
│   │   ├── assets/              # Tài nguyên được import từ mã nguồn
│   │   └── styles/              # CSS và token giao diện dùng chung
│   └── tests/                   # Kiểm thử frontend và dữ liệu demo
├── backend/
│   ├── src/main/java/com/tlcn/backend/
│   │   ├── auth/                # Xác thực, OTP, phiên đăng nhập và OAuth
│   │   ├── academic/            # Chương trình, chủ đề và bài học
│   │   ├── classroom/           # Lớp học và thành viên
│   │   ├── assessment/          # Ngân hàng câu hỏi, đề kiểm tra và bài làm
│   │   ├── mastery/             # Mức độ thành thạo và khoảng trống kiến thức
│   │   ├── learningpath/        # Lộ trình và các bước củng cố
│   │   └── exercise/            # Sinh, duyệt và giao bài luyện tập
│   ├── src/main/resources/      # Cấu hình Spring và migration cơ sở dữ liệu
│   ├── src/test/                # Kiểm thử backend
│   └── .env.example             # Mẫu biến môi trường
└── .github/workflows/           # Quy trình kiểm thử và build trên GitHub
```

## Quy ước phát triển

- Dùng `npm ci` để cài đúng lockfile. Cập nhật lockfile cùng thay đổi dependency.
- Nhóm trang, component, CSS và API theo tính năng. Dùng lại layout và component chung khi phù hợp.
- Giữ hợp đồng REST API và kiểm tra quyền ở backend. Kiểm thử chức năng bằng tài khoản và dữ liệu demo.

## Xử lý lỗi thường gặp

| Hiện tượng                                      | Cách kiểm tra                                                                                                                                  |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend local không gọi được API               | Kiểm tra backend đang chạy ở cổng 8080 hoặc cấu hình lại `VITE_API_TARGET` rồi khởi động lại Vite.                                             |
| Báo lỗi “Chưa cấu hình dịch vụ ảnh đại diện”    | Kiểm tra đủ ba biến Cloudinary trong file cấu hình env. Redeploy hoặc tạo lại container sau khi đặt biến đối với trường hợp môi trường deploy. |
| Container không kết nối được MySQL hoặc Redis   | Kiểm tra địa chỉ host hoặc tên dịch vụ trong mạng Docker, cổng và quyền kết nối.                                                               |
| Sinh bài AI báo dịch vụ tạm thời không khả dụng | Kiểm tra Redis và cấu hình nhà cung cấp AI ở backend.                                                                                          |
| Refresh đường dẫn giao diện báo 404             | Kiểm tra quy tắc SPA fallback về `index.html`.                                                                                                 |
| Đăng nhập Google chưa khả dụng                  | Kiểm tra Spring profile `google`, thông tin OAuth và URL callback của môi trường.                                                              |
### Lấy hoạt động cho chương trình đã sao chép trước đây

Trong **Chương trình học → Chương trình của tôi**, mở bài học và chọn **Thêm hoạt động**.
Nếu bản sao còn giữ tên mặc định và có chương trình chung tương ứng, chọn
**Lấy hoạt động từ chương trình chung** để đưa hoạt động vào biểu mẫu. Giáo viên
kiểm tra nội dung rồi chọn **Lưu bài học**. Thao tác lấy không ghi đè hoạt động
đã có. Chương trình sao chép mới đã bao gồm hoạt động tại thời điểm sao chép.

### Rà soát giao diện bằng Chrome

Khi frontend và backend đang chạy với tài khoản demo, chạy `node scripts/ui-audit.mjs`
từ thư mục gốc. Script dùng hồ sơ Chrome tạm riêng và xuất báo cáo JSON ra stdout.
Có thể đặt `CHROME_PATH`, `EDULEARN_URL` và `UI_WIDTHS` để đổi đường dẫn Chrome,
địa chỉ hoặc độ rộng màn hình. Đặt `UI_STUDENT_LESSONS` thành danh sách ID bài học
demo phân cách bằng dấu phẩy để kiểm tra thêm hoạt động đã lưu. `UI_SCREENSHOTS`
chỉ định thư mục lưu ảnh nếu cần. Script kiểm tra điều hướng, tràn ngang, nút mở/đóng,
phân quyền API và năm dạng hoạt động bằng dữ liệu thử riêng. Các thao tác ghi hoặc xóa
dữ liệu thực không được tự động thực hiện.
