# Sơ đồ tiếp nối V1

```mermaid
flowchart TD
 A["Khám phá / Hồ sơ hộ"] --> B["Chi tiết hoặc chọn nhanh"]
 B --> C["Ngày, giờ, số khách"]
 C --> D{"Đã thêm vào giỏ"}
 D -->|Chọn tiếp| A
 D -->|Xem giỏ| E["Tạm tính toàn giỏ và từng hộ"]
 E --> F["Báo giá, Voucher riêng, xem điều kiện"]
 F -->|Đổi giá| G["Giá cũ/mới → kiểm lại cam kết"]
 F -->|Gửi giữ chỗ| H["Kết quả từng hộ"]
 H -->|Chưa rõ| X["Tra mã thao tác"]
 X --> H
 H --> P["Chi tiết theo booking ID"]
 T["Chuyến đi / Thông báo / Tin nhắn"] --> P
```

```mermaid
flowchart TD
 A["Tổng quan · thời hạn và công việc"] --> O["Chi tiết đúng booking ID"]
 L["Lịch phục vụ · ngày/tuần/tháng"] --> O
 S["Đơn đặt / Tin nhắn / Thông báo"] --> O
 O --> A
 D["Dịch vụ"] --> W["Danh sách nhóm và trạng thái"]
 W --> F["Biểu mẫu theo loại"]
 F --> R["Xem lại → gửi duyệt"]
 R --> P["Tiến độ 6 trạng thái"]
 P -->|Tới bước thiếu| F
 P --> K["Lịch mở bán · nguồn lực/tạm ngưng"]
 K --> P
 M["Quản lý"] --> R2["Tiền và kinh doanh · 3 nguồn nhìn"]
```

- Các thẻ khách dùng tên; mã đơn để tham chiếu. Cần xử lý chỉ hiện việc thuộc vai. Các trạng thái chờ người khác có bước theo dõi, hạn và lịch sử.
- Một đích chi tiết giữ vị trí quay lại. Thêm giỏ xong khôi phục vị trí và bộ lọc của nguồn. Khi mở cùng dịch vụ qua một điểm, đi theo place ID và house ID. Đối tượng bị hạn chế có lời giải thích.
- Header hộ dùng Tin nhắn và Thông báo. Cài đặt và hồ sơ tài khoản hộ nằm trong Quản lý. Hồ sơ hộ cung cấp dịch vụ dẫn theo route hồ sơ hộ, trang Cá nhân của khách dùng đích riêng.
- Lịch mở bán và Lịch phục vụ thống nhất ngày chọn và lưới ngày thật. Ngày có hoạt động hiển thị số/tín hiệu và danh sách bên dưới. Hộ mở cùng đơn từ tất cả lối vào.
- Màn nhỏ cần vùng chạm đủ lớn, tiêu đề đọc được, focus có vòng, cuộn nội dung độc lập với thanh dưới. Dialog đặt tiêu điểm theo thứ tự, trả focus về nơi mở khi đóng. Giữ textbox và nội dung trong phiên khi mở lại bước xem trước.
