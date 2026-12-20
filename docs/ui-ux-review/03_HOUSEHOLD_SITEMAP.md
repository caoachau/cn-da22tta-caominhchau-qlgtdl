# Sitemap hộ dân

```mermaid
flowchart TD
E["Mở app hộ hoặc Cá nhân khách"] --> A["Đăng nhập → Hồ sơ hộ & điểm đầu"]
A --> G["Xem lại → Gửi → Chờ / cần bổ sung / duyệt"]
G --> C["Hợp tác → nhận tiền → chọn kỳ → kích hoạt"]
C --> W["Tổng quan"]
W --> B["Đơn đặt → danh sách / yêu cầu / ghi đơn"]
B --> D["Chi tiết → xác nhận / phục vụ / hủy"]
W --> L["Lịch → ngày / tuần / tháng → khung giờ / đồ dùng / tạm ngưng"]
W --> S["Dịch vụ → phòng / dịch vụ / sản phẩm / tài nguyên"]
S --> F["Nhập / ảnh / giá → xem lại → gửi duyệt"]
F --> L
W --> Q["Quản lý → kinh doanh / hồ sơ / quảng bá / cài đặt"]
W --> N["Header → Tin nhắn / Thông báo / Cá nhân"]
```

Đơn mở từ Dashboard, lịch, tab Đơn đặt, thông báo hoặc chi tiết kinh doanh. Quản lý đồ dùng xuất hiện ở Dịch vụ và Lịch. Hộ có thể tới lịch từ tab Lịch hoặc chi tiết dịch vụ. Quyền tài khoản quyết định workspace. Sau xem lại nội dung, gửi duyệt đưa về trạng thái phiên bản. Sau xem lại lịch, chọn mở nhận hoặc giữ để mở sau. Quay lại trên biểu mẫu/chi tiết về lớp trước. Hộ dùng Navigator tại URL gốc `/`.

[Luồng thao tác](06_HOUSEHOLD_USER_FLOWS.md)
