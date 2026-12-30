# MySQL kiểm thử bằng Docker Compose

[Tệp Compose](../backend/test/docker-compose.yml) chạy MySQL 8.4 trên `127.0.0.1:33307` theo cấu hình mặc định. Các lệnh npm của [backend](../backend/package.json) dùng trực tiếp tệp này. Backend và ba giao diện được [khởi chạy riêng](../README.md#cai-dat).

Sau khi cài các gói npm và bật Docker Desktop ở chế độ Linux containers, chạy từ thư mục gốc của kho mã.

```powershell
npm.cmd run test:db:up
npm.cmd run test:integration
```

Để xem dữ liệu thử trong MySQL Workbench, chạy thêm `npm.cmd run test:db:prepare`. Lệnh tạo một schema riêng, nạp dữ liệu cơ bản và in tên schema trong kết quả JSON. Xem [hướng dẫn kiểm thử](../backend/test/README.md) để kết nối.

Chỉ chạy `npm.cmd run test:db:down` khi có thể xóa dữ liệu thử. Lệnh này dừng container và xóa volume của MySQL kiểm thử.
