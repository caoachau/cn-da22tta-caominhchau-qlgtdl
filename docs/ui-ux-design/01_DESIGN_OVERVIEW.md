# Thiết kế trải nghiệm Nếp.

**Task 1 · 16/12/2026**  
Commit khảo sát `a8a869b0159aa1117fe028e0d5742f364680c83a`. Mốc tài chính `e5cd9da5ebba35d72c641fa1e7e6a7303c3e47d2`. Thiết kế cho khách và hộ. Admin là vai đối chiếu.

[Mở prototype cục bộ](prototype/index.html) · [Chỉ mục hình thiết kế và so sánh](16_VISUAL_INDEX.md) · [Nguồn khảo sát](evidence/BASELINE.md)

Giải nén toàn bộ ZIP rồi mở `prototype/index.html` trong Chrome hoặc Edge. Dùng danh sách Màn hình ở thanh trên để đổi vai và tình huống, hoặc dùng năm tab trong thiết kế. Bật **Xem wireframe** để xem cấu trúc thay cho phối cảnh.

## Mười quyết định đã duyệt

| # | Quyết định | Vị trí thể hiện |
|---|---|---|
| 1 | Khách giữ Khám phá, Đã lưu, Chuyến đi, Tin nhắn, Cá nhân | [Kiến trúc khách](04_CUSTOMER_INFORMATION_ARCHITECTURE.md) |
| 2 | Hộ giữ Tổng quan, Đơn đặt, Lịch, Dịch vụ, Quản lý | [Kiến trúc hộ](07_HOUSEHOLD_INFORMATION_ARCHITECTURE.md) |
| 3 | Một trung tâm Chuyến đi | [Chi tiết màn khách](05_CUSTOMER_SCREEN_SPECIFICATIONS.md) |
| 4 | Thêm giỏ xong chọn tiếp tại chỗ | [Luồng khách](06_CUSTOMER_USER_FLOWS.md) |
| 5 | Tổng quan hộ thích ứng theo tình trạng | [Chi tiết màn hộ](08_HOUSEHOLD_SCREEN_SPECIFICATIONS.md) |
| 6 | Lịch phục vụ và Lịch mở bán | [Luồng hộ](09_HOUSEHOLD_USER_FLOWS.md) |
| 7 | Biểu mẫu thích ứng và tiến độ mở bán | [Chi tiết màn hộ](08_HOUSEHOLD_SCREEN_SPECIFICATIONS.md) |
| 8 | Một trung tâm tiền, các nguồn và kỳ minh bạch | [Ma trận đối chiếu](10_CROSS_ROLE_STATE_AND_ACTION_MATRIX.md) |
| 9 | Dùng nhận diện, chuẩn hóa thành phần và truy cập | [Design System](03_DESIGN_SYSTEM.md) |
| 10 | Giữ cấu trúc Admin đã chốt | [Bản đồ chuyển màn](11_NAVIGATION_AND_SCREEN_MAPPING.md) |

## Tám nhóm bàn giao

Mỗi nhóm có nguồn hiện trạng, nguyên nhân, tổ chức mới, liên kết wireframe/UI, quy tắc, dữ liệu và tiêu chí. [Bảng nhóm và so sánh](12_CURRENT_VS_PROPOSED.md)

| Nhóm | Tài liệu chính |
|---|---|
| Nền tảng chung | Design System, quy tắc điều hướng, tiêu chí tiếp cận |
| Khám phá và lựa chọn | Kiến trúc khách, C01–C07 |
| Giỏ và đặt chỗ | C08–C10, luồng giỏ, tiêu chí giữ chỗ và nhóm hộ |
| Chuyến đi và chăm sóc | C11–C17, trạng thái từng vai, đổi lịch và xác nhận |
| Gia nhập và tổng quan hộ | H01–H04, tiến độ thiết lập, trạng thái hợp tác |
| Dịch vụ và mở bán | H05–H09, điều kiện theo loại và đích sửa đúng chỗ |
| Lịch, đơn, phục vụ | H10–H15, quy tắc hàng đợi và trạng thái |
| Tiền và kinh doanh | H16–H20, chế độ và đối chiếu nguồn tiền |

**Cách đọc**. Ảnh “Trước” đến từ khảo sát đang chạy. Ảnh “Đề xuất” và wireframe lấy từ prototype. Các thao tác trong prototype mô phỏng cục bộ để duyệt thiết kế. Những dòng thay đổi kỹ thuật cần duyệt được nêu với phạm vi và phương án khi dùng hợp đồng sẵn có. [Tác động kỹ thuật](14_TECHNICAL_IMPACT_AND_IMPLEMENTATION_PLAN.md) · [Quyết định còn mở](15_OPEN_DESIGN_DECISIONS.md)
