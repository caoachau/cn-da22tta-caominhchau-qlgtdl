# Sitemap Admin

```mermaid
flowchart TD
A["/ → Đăng nhập Admin"] --> D["Tổng quan quản trị"]
D --> C["Quản trị cộng đồng"]
D --> F["Tài chính"]
D --> B["Chuông → hàng chờ xét duyệt"]
C --> R["Hộ · Điểm · Phòng · Dịch vụ · Sản phẩm → hồ sơ duyệt"]
C --> O["Đặt chỗ và sổ tiền → chi tiết đơn"]
C --> U["Phản ánh · Danh mục · Banner · Bài viết · Tài khoản"]
F --> Q["Tổng quan · tiền vào · quyết toán · hoàn · giải ngân"]
F --> M["Công nợ · đối soát · chi phí · báo cáo"]
F --> T["Tranh chấp · hợp tác · chính sách · voucher"]
R --> X["Bộ lọc · bảng · phiên bản · modal"]
Q --> X
M --> X
T --> X
```

Sidebar gồm 12 mục Quản trị cộng đồng và 13 mục Tài chính. Trên màn nhỏ, Sidebar mở thành drawer. Có ba lối vào hàng chờ duyệt là Sidebar, Dashboard và chuông. Các hàng đợi tài chính và màn nghiệp vụ cũng mở cùng chi tiết đơn. Khi đóng modal trở về bảng và bộ lọc đang dùng. Admin chuyển mục bằng React state tại `/`. Tải lại trình duyệt đưa về đăng nhập.

[Chỉ mục ảnh](09_SCREENSHOT_INDEX.md)
