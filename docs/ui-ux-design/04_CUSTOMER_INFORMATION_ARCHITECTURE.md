# Kiến trúc thông tin khách

```mermaid
flowchart TD
 Root["Khách · 5 tab"] --> Home["Khám phá"]
 Root --> Save["Đã lưu"]
 Root --> Trips["Chuyến đi"]
 Root --> Chat["Tin nhắn"]
 Root --> Profile["Cá nhân"]
 Home --> Search["Tìm kiếm ⇄ Bản đồ · chung bộ lọc"]
 Home --> House["Hộ → điểm → nhóm nội dung"]
 Home --> Detail["Chi tiết theo loại"]
 House --> Detail
 Search --> Detail
 Save --> Detail
 Detail --> Pick["Chọn ngày / giờ / món"]
 Pick --> Add["Đã thêm"]
 Add --> Back["Chọn tiếp tại nguồn"]
 Add --> Cart["Giỏ · mỗi hộ một nhóm"]
 Cart --> Result["Kết quả · mở đúng mã đơn"]
 Trips --> Order["Chi tiết đơn thống nhất"]
 Result --> Order
 Chat --> Thread["Hội thoại / liên kết yêu cầu"]
 Thread --> Order
 Profile --> Support["Hồ sơ, bảo mật, hỗ trợ, đăng ký hộ"]
```

**Khám phá**. 1) Header, chọn địa phương, tìm kiếm, bản đồ. 2) Một banner ưu tiên, nội dung khác nằm sau thao tác chỉ hướng rõ. 3) Tám danh mục đã duyệt. 4) Việc cần chú ý chỉ hiện khi có đối tượng thật và theo quyền. 5) Hộ và điểm nổi bật, 2–4 thẻ. 6) Lưu trú, ẩm thực, trải nghiệm và gói, tối đa 2–4 thẻ mỗi nhóm có dữ liệu. 7) Đặc sản, 2–4 thẻ. 8) Câu chuyện, 1–2 mục. “Xem thêm” mở kết quả có bộ lọc; các nhóm thiếu nội dung được ẩn ở Khám phá, danh mục đã thống nhất vẫn có trang trống đúng loại. Ở tablet, tăng cột theo không gian dùng được, giữ thứ tự. Khách chỉ thấy giá tham khảo/đơn vị khi nguồn trả được.

**Chuyến đi**. Cần xử lý hiển thị trên đầu khi có việc của người đang xem. Sắp tới, Đang đi và Lịch sử là nhóm làm việc. “Tất cả đơn” là phạm vi lọc của cùng màn. Tìm theo mã về dùng đầu vào hiện có. Tìm bao phủ toàn bộ theo hộ/dịch vụ cần quyết định phạm vi API tại [tác động kỹ thuật](14_TECHNICAL_IMPACT_AND_IMPLEMENTATION_PLAN.md).

**Tin nhắn**. Hội thoại mang liên kết nội dung hoặc đơn. Cột Yêu cầu cho thấy thời hạn và người cần quyết định. Thao tác chính thức mở chi tiết dùng chung.

**Cá nhân**. Hồ sơ, đổi mật khẩu hiện có, bảo mật, hỗ trợ và đăng ký hộ. Điểm vào cũ cho chuyến đi đã hoàn thành/đã lưu mở đúng tab với bộ lọc; không cần thêm danh sách riêng. Phiên khách vãng lai thấy cổng đăng nhập tại tác vụ cần quyền.

[Đặc tả màn khách](05_CUSTOMER_SCREEN_SPECIFICATIONS.md) · [Luồng và chuyển màn](06_CUSTOMER_USER_FLOWS.md)
