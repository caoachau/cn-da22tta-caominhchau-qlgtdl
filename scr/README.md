# Mã nguồn Nếp

Từ bảng dưới đây, chọn thành phần để xem mã nguồn hoặc mở tệp khởi chạy để lần theo luồng xử lý. Chạy các lệnh trong [hướng dẫn cài đặt](../README.md#cai-dat) từ thư mục gốc chứa [package.json](../package.json).

| Thành phần | Mã nguồn | Điểm bắt đầu |
| --- | --- | --- |
| Ứng dụng Khách du lịch | [flutter_khach](../frontend/mobile-app/flutter_khach/) | [main.dart](../frontend/mobile-app/flutter_khach/lib/main.dart) |
| Ứng dụng Hộ dân | [flutter_ho](../frontend/mobile-app/flutter_ho/) | [main.dart](../frontend/mobile-app/flutter_ho/lib/main.dart) |
| Thư viện chung cho hai ứng dụng Flutter | [tourism_ui](../frontend/mobile-app/tourism_ui/lib/) | [app.dart](../frontend/mobile-app/tourism_ui/lib/src/app.dart) |
| Website quản trị | [admin-web](../frontend/admin-web/src/) | [App.jsx](../frontend/admin-web/src/App.jsx) |
| REST API | [backend](../backend/src/) | [server.js](../backend/src/server.js) và [app.js](../backend/src/app.js) |
| Cơ sở dữ liệu MySQL | [Các phiên bản lược đồ](../backend/migrations/) | [migrate.js](../backend/scripts/migrate.js) |

Các đường dẫn này trỏ trực tiếp tới bản mã nguồn đang dùng. [Công cụ build](../scripts/), [npm workspaces](../package.json) và [Render](../render.yaml) phụ thuộc vào vị trí hiện tại của `frontend/` và `backend/`.
