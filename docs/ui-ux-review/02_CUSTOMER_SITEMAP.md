# Sitemap khách

```mermaid
flowchart TD
E["/mobile/ hoặc liên kết công khai"] --> K["Khám phá"]
K --> C["Tìm kiếm · địa phương · bản đồ · nhóm dịch vụ"]
K --> H["Hộ → điểm → phòng / dịch vụ / sản phẩm"]
C --> D["Chi tiết công khai"]
H --> D
D --> L["Ngày, khung giờ, số người → giỏ nhóm theo hộ"]
L --> O["Kiểm điều kiện → giữ chỗ → chi tiết đơn"]
D --> Q["Hỏi dịch vụ / lưu"]
K --> S["Đã lưu → chi tiết"]
K --> T["Chuyến đi → nhóm / ngày / tất cả đơn → chi tiết"]
T --> O
O --> R["Thanh toán · điều chỉnh · hủy · hoàn thành · đánh giá · chứng từ"]
K --> M["Tin nhắn → cuộc trò chuyện"]
K --> P["Cá nhân → sửa hồ sơ / gia nhập hộ"]
K --> N["Header → tìm kiếm / giỏ / thông báo"]
```

Các tab dưới là Khám phá, Đã lưu, Chuyến đi, Tin nhắn, Cá nhân. Trang con dùng Quay lại để trở về lớp mở trước đó. Lối tắt tìm kiếm ở header và ô tìm, giỏ ở header và sau thêm hạng mục, đơn xuất hiện trong Activity Center, Chuyến đi và thông báo. Tin nhắn và Yêu cầu dẫn tới hai kênh khác nhau. Giỏ, thông báo, tin nhắn thành viên và thao tác đặt yêu cầu quyền thích hợp. Sau gửi giữ chỗ, màn chi tiết mở theo mã đơn mới. Liên kết công khai có mẫu `#/kham-pha/<loại>/<id>` theo mã `customer_support.dart`. Các màn nội bộ dùng cùng URL gốc.

[Luồng thao tác](05_CUSTOMER_USER_FLOWS.md)
