# QUY ƯỚC LẬP TRÌNH VÀ PHÁT TRIỂN MÃ NGUỒN – EDULEARN

## 1. Mục đích và phạm vi áp dụng

Tài liệu thống nhất các quy ước tổ chức mã nguồn, đặt tên, lập trình, kiểm thử và phối hợp phát triển nền tảng học tập cá nhân hóa EduLearn. Phạm vi áp dụng gồm Backend, Frontend và các thành phần hỗ trợ phát triển trong repository.

Các nội dung mô tả cách tổ chức và quy ước được ghi nhận từ mã nguồn, cấu hình và lịch sử phát triển của dự án. Tài liệu không thay thế kết quả kiểm thử hoặc báo cáo đo lường chất lượng mã nguồn. Hướng dẫn cài đặt và vận hành được trình bày tại [README.md](README.md).

## 2. Tổ chức mã nguồn

### 2.1. Backend

**Hiện trạng:** Backend sử dụng Java 21, Spring Boot và Maven Wrapper. Mã nguồn trong [com.tlcn.backend](backend/src/main/java/com/tlcn/backend/) được tổ chức theo mô-đun nghiệp vụ (Package by Feature), kết hợp kiến trúc phân tầng (Layered Architecture).

| Thành phần | Trách nhiệm | Ví dụ |
| --- | --- | --- |
| `controller` | Tiếp nhận yêu cầu HTTP, gọi dịch vụ và trả về phản hồi | `AssessmentController` |
| `service`, `service.impl` | Xử lý nghiệp vụ, kiểm tra quyền và quản lý giao dịch khi cần | `ClassroomService`, `ClassroomServiceImpl` |
| `repository` | Truy xuất dữ liệu thông qua Spring Data JPA | `ClassroomRepository` |
| `entity` | Ánh xạ dữ liệu và quan hệ trong cơ sở dữ liệu | `Classroom` |
| `dto` | Định nghĩa dữ liệu đầu vào và đầu ra của API | `ClassroomRequest`, `ClassroomResponse` |

Các mô-đun chính gồm `auth`, `user`, `academic`, `classroom`, `assessment`, `mastery`, `learningpath` và `exercise`. Cấu hình, tài nguyên và migration nằm trong `src/main/resources/`; kiểm thử nằm trong `src/test/`.

Các mô-đun phân tách trách nhiệm Controller – Service – Repository; cấu trúc thư mục cụ thể phụ thuộc vào trách nhiệm của từng mô-đun.

### 2.2. Frontend

**Hiện trạng:** Frontend sử dụng React, JavaScript/JSX và Vite. Mã nguồn [frontend/src](frontend/src/) được nhóm theo tính năng (Feature-based Architecture).

| Thư mục | Trách nhiệm |
| --- | --- |
| `app/` | Định tuyến, layout và provider |
| `features/` | Trang, thành phần, dịch vụ API và CSS theo tính năng |
| `shared/` | Thành phần, tiện ích và dịch vụ dùng chung |
| `assets/`, `styles/` | Tài nguyên và định dạng giao diện dùng chung |
| `prototypes/` | Các bản mẫu giao diện, tách khỏi ứng dụng chính |

Ví dụ, [features/assessments](frontend/src/features/assessments/) gồm `components/`, `pages/`, `services/` và `styles/`. Kiểm thử Frontend đặt trong `frontend/tests/`.

## 3. Quy ước đặt tên

Các quy ước đặt tên dưới đây được minh họa bằng ví dụ trong mã nguồn EduLearn.

| Đối tượng | Quy ước | Ví dụ |
| --- | --- | --- |
| Package Java | Chữ thường, viết liền | `assessment`, `learningpath` |
| Lớp, interface Java | PascalCase; hậu tố thể hiện vai trò khi phù hợp | `AssessmentController`, `ClassroomService` |
| Lớp triển khai dịch vụ | PascalCase; hậu tố `Impl` khi triển khai theo mô hình interface | `ClassroomServiceImpl` |
| DTO, ngoại lệ | PascalCase; tên thể hiện mục đích | `ClassroomRequest`, `ClassroomConflictException` |
| Phương thức, hàm, biến và tham số | camelCase; tên hàm ưu tiên động từ | `createQuestion()`, `studentId` |
| Hằng số Java | UPPER_SNAKE_CASE | `GAP_THRESHOLD` |
| React Component, trang và tệp JSX | PascalCase; trang thường có hậu tố `Page` | `AssessmentsPage.jsx`, `MasteryPanel.jsx` |
| React Hook | Tiền tố `use`, camelCase | `useRegistration.js` |
| Tệp dịch vụ JavaScript | camelCase | `assessmentApi.js`, `httpClient.js` |
| Thư mục tính năng và tệp CSS | Chữ thường, có thể dùng dấu gạch ngang | `learning-paths/`, `student-assessment-overview.css` |
| Bảng, cột SQL | snake_case | `assessment_attempts`, `classroom_id` |
| Tệp kiểm thử | Hậu tố `Tests.java` hoặc `.test.js` theo quy ước hiện có | `MasteryFlowTests.java`, `httpClient.test.js` |

## 4. Quy ước lập trình Backend

Các cách triển khai dưới đây được minh họa từ mô-đun [classroom](backend/src/main/java/com/tlcn/backend/classroom/) và [assessment](backend/src/main/java/com/tlcn/backend/assessment/):

- Sử dụng constructor injection và trường `private final` cho các phụ thuộc phù hợp.
- Kiểm tra dữ liệu đầu vào bằng DTO và Bean Validation, ví dụ `@Valid`, `@NotBlank`.
- Đặt logic nghiệp vụ và ranh giới giao dịch tại Service khi cần, sử dụng `@Transactional` phù hợp với thao tác đọc/ghi.
- Thực hiện xác thực và kiểm tra quyền truy cập tài nguyên tại Backend; không chỉ dựa vào việc ẩn giao diện ở Frontend.

### REST API và xử lý ngoại lệ

- Đặt API theo tài nguyên, sử dụng HTTP method và mã trạng thái phù hợp. Ví dụ: `GET /api/classrooms`, `POST /api/classrooms`, `DELETE /api/classrooms/{id}`.
- Sử dụng DTO để định nghĩa hợp đồng trao đổi dữ liệu; kiểm tra đầu vào và trả thông tin lỗi có ý nghĩa.
- Duy trì định dạng lỗi của mô-đun hiện có. Ví dụ [ClassroomExceptionHandler](backend/src/main/java/com/tlcn/backend/classroom/controller/ClassroomExceptionHandler.java) trả `code`, `message` và `fieldErrors` khi có lỗi xác thực dữ liệu.

## 5. Quy ước lập trình Frontend

- Sử dụng React Component dạng hàm và Hooks phù hợp; tách thành phần giao diện, dịch vụ API và CSS theo tính năng.
- Tái sử dụng thành phần tại `shared/components/` và tiện ích chung khi cần.
- Tập trung giao tiếp HTTP qua [httpClient.js](frontend/src/shared/services/httpClient.js), xử lý trạng thái và phản hồi lỗi phù hợp với hợp đồng API.
- Không đưa prototype vào ứng dụng chính. Duy trì các giới hạn import đã được cấu hình trong [eslint.config.js](frontend/eslint.config.js):

| Thư mục chứa mã nhập | Không được import trực tiếp theo cấu hình ESLint |
| --- | --- |
| `src/shared/` | `app/`, `features/`, `prototypes/` |
| `src/features/` | `app/`, `prototypes/` |
| `src/app/` | `prototypes/` |

Quy tắc áp dụng cho các đường dẫn import thuộc phạm vi cấu hình ESLint.

## 6. Quy ước dữ liệu và migration

**Hiện trạng:** Dữ liệu nghiệp vụ được lưu trữ trong MySQL; thực thể được ánh xạ bằng JPA. Các phiên bản migration tại [db/migration](backend/src/main/resources/db/migration/) sử dụng định dạng `V<phiên-bản>__<mô-tả>.sql`. Việc chạy Flyway và chế độ Hibernate phụ thuộc cấu hình môi trường; CI có kiểm tra migration trên MySQL.

## 7. Kiểm thử và kiểm soát chất lượng mã nguồn

**Hiện trạng:**

- Backend sử dụng kiểm thử Spring Boot/JUnit, ví dụ [MasteryFlowTests.java](backend/src/test/java/com/tlcn/backend/mastery/MasteryFlowTests.java).
- Frontend sử dụng Node test runner, ví dụ [httpClient.test.js](frontend/tests/httpClient.test.js).
- ESLint kiểm tra JavaScript/JSX, React Hooks và các giới hạn import; GitHub Actions thực hiện các bước kiểm thử, build và kiểm tra bảo mật theo [ci.yml](.github/workflows/ci.yml).
- Lệnh lint trong CI là `npm run lint -- --max-warnings=0`, không cho phép lỗi hoặc cảnh báo ESLint tại bước này.

Các lệnh kiểm tra trước khi tích hợp thay đổi (Windows PowerShell):

| Thư mục | Lệnh | Mục đích |
| --- | --- | --- |
| `backend/` | `.\mvnw.cmd -B clean package` | Build và kiểm thử Backend |
| `frontend/` | `npm ci` | Cài đúng phụ thuộc theo lockfile |
| `frontend/` | `npm run lint -- --max-warnings=0` | Kiểm tra mã nguồn Frontend |
| `frontend/` | `npm test` | Kiểm thử Frontend |
| `frontend/` | `npm run build` | Build Frontend |

## 8. Quy ước phối hợp phát triển với Git

**Hiện trạng:** Repository sử dụng các nhánh phát triển theo tính năng/sửa lỗi, Pull Request và GitHub Actions. Lịch sử có các tiền tố commit như `feat`, `fix`, `docs` và `chore`, nhưng chưa đồng nhất tuyệt đối.

## 9. Bảo mật mã nguồn

**Hiện trạng:**

- Dự án sử dụng [mẫu biến môi trường](backend/.env.example) để cấu hình cục bộ và loại trừ các tệp môi trường chứa thông tin cấu hình riêng khỏi Git.
- Backend kiểm tra quyền truy cập tài nguyên. [classroomApi.js](frontend/src/features/classrooms/services/classroomApi.js) lấy mã CSRF từ `/api/csrf` và gửi mã theo tiêu đề do máy chủ chỉ định khi thực hiện các yêu cầu thay đổi dữ liệu.
- GitHub Actions có bước Gitleaks kiểm tra lịch sử Git và các bước kiểm tra phụ thuộc theo [ci.yml](.github/workflows/ci.yml). Kết quả quét được đánh giá riêng trong báo cáo chất lượng mã nguồn.
