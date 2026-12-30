# Cài đặt và dữ liệu thử nghiệm

Mở PowerShell tại thư mục gốc sau khi tải kho mã. Làm theo [hướng dẫn cài đặt và khởi chạy](../README.md#cai-dat) để chuẩn bị Node.js, Flutter, MySQL và ba giao diện.

| Mục đích | Tệp dùng để cấu hình | Cách sử dụng |
| --- | --- | --- |
| Chạy REST API | [backend/.env.example](../backend/.env.example) | Sao chép thành `backend/.env` khi cài lần đầu. Cấu hình kết nối MySQL và tạo khóa JWT riêng. |
| Chạy website quản trị | [frontend/admin-web/.env.example](../frontend/admin-web/.env.example) | Sao chép thành `frontend/admin-web/.env` và giữ đường dẫn API tương đối khi dùng Vite cục bộ. |
| Build hai ứng dụng Flutter | [build-mobile-web.ps1](../scripts/build-mobile-web.ps1) | Chạy `npm.cmd run build:mobile` sau khi chuẩn bị Flutter và các gói phụ thuộc. |
| Kiểm thử tích hợp | [backend/.env.test.example](../backend/.env.test.example) | Dùng MySQL kiểm thử riêng theo [hướng dẫn Docker](../docker/). |
| Triển khai API | [Hướng dẫn Render](../backend/RENDER.md) | Kiểm tra kho mã, nhánh và biến môi trường trước khi triển khai. |

## Chọn dữ liệu phù hợp

- **Kiểm tra cấu trúc và quan hệ dữ liệu.** [Bộ dữ liệu thử cơ bản](../backend/test/support/fixtures.js) được nạp bằng [công cụ chuẩn bị MySQL](../backend/scripts/prepare-test-database.js). Dữ liệu này dùng để kiểm tra bằng SQL, không cấp tài khoản đăng nhập ứng dụng.
- **Xem kịch bản trình diễn.** [Tài liệu trình diễn](../showcase/README.md) mô tả bộ dữ liệu minh họa và môi trường riêng. Xem thêm [kịch bản theo vai trò](../task2-data-design/13_CROSS_ROLE_DEMO_SCRIPTS.md).
- **Chạy hệ thống với dữ liệu hiện có.** Giữ nguyên cấu hình cục bộ. Kiểm tra kết nối và lịch sử migration theo hướng dẫn chính trước khi chạy. Không nạp dữ liệu thử vào cơ sở dữ liệu đang sử dụng.

[Kiểm tra kết nối API](http://127.0.0.1:5000/api/ready) · [Tra cứu API](../README.md#api) · [Kết quả kiểm thử](../README.md#kiem-thu)
