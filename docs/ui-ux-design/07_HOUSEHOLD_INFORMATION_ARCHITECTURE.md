# Kiến trúc thông tin hộ

```mermaid
flowchart TD
  S["Tài khoản hiện tại"] --> G["Hồ sơ hộ + điểm đầu → duyệt"]
  G --> C["Hợp tác → điều kiện → có thể nhận khách"]
  C --> W["Workspace hộ · 5 tab"]
  W --> H["Tổng quan thích ứng"]
  W --> O["Đơn đặt · hàng đợi, nguồn, yêu cầu"]
  W --> L["Lịch"]
  W --> D["Dịch vụ · 6 nhóm"]
  W --> M["Quản lý"]
  L --> P["Lịch phục vụ · khách và công việc"]
  L --> B["Lịch mở bán · giờ, phòng, đồ dùng, tạm ngưng"]
  H --> X["Chi tiết đơn dùng chung"]
  O --> X
  P --> X
  D --> V["Biểu mẫu → xem lại → duyệt → tiến độ"]
  V --> B
  M --> F["Tiền và kinh doanh · 3 chế độ"]
  M --> N["Hợp tác, quảng bá, chăm sóc, Voucher, tài khoản"]
  F --> X
```

**Tổng quan** là lối đi tới việc cần làm. Hộ mới thấy tiến độ, một hành động tiếp theo có điều kiện. Hộ hoạt động thấy việc với hạn gần nhất, hôm nay/sắp đến, đang ở, trả phòng, hoạt động, phản hồi và cảnh báo. Đơn chờ khách thanh toán hiện dưới nhóm đang chờ khi liên quan, không tính vào việc bắt buộc của hộ.

**Đơn đặt** là nơi quản lý đơn và đi tới yêu cầu. Các tab, bộ lọc và thẻ chỉ mở cùng chi tiết theo booking ID. **Lịch** giữ chung khoảng ngày/điểm đã chọn khi chuyển chế độ, phân biệt bản ghi khung mở và khách đã có cam kết. **Dịch vụ** phân theo hoạt động bán, có Lưu trú, Ẩm thực, Trải nghiệm, Gói kết hợp, Đặc sản, Dịch vụ khác. Điểm và đồ dùng là điều kiện hỗ trợ, về cùng trang quản lý gốc.

**Quản lý** có Tiền và kinh doanh, Hợp tác và gia hạn, Hồ sơ và quảng bá, Đánh giá và chăm sóc khách, Voucher, Tài khoản và hỗ trợ. Các điểm vào từ Tổng quan/chi tiết theo đối tượng vào đúng màn tài chính hoặc chứng từ đang xét.

[Đặc tả hộ](08_HOUSEHOLD_SCREEN_SPECIFICATIONS.md) · [Luồng hộ](09_HOUSEHOLD_USER_FLOWS.md)
