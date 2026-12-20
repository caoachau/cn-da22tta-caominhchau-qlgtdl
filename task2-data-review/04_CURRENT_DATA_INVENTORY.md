# Kiểm kê thực tế

MySQL 8.4.11. Thời điểm đọc 2026-12-16T08:57:05Z (UTC, giờ Việt Nam cộng 7). Cột gốc lấy từ manifest NepQuality và cấu hình seed; cột hiện tại là số đo demo 5097.

| Đối tượng | Bộ gốc | Demo đang chạy | Phạm vi |
| --- | --- | --- | --- |
| Địa phương | Asset hiện hành | 34 tỉnh/thành, 3.321 xã/phường/đặc khu | Chưa có bảng địa phương MySQL |
| Tài khoản Admin/Khách/Hộ | 1 / 3 / 4 | 1 / 3 / 5 | Tất cả ACTIVE trong snapshot |
| Hộ đã duyệt | 4 | 5 | Thêm 1 hộ probe đã duyệt có điểm đầu tiên |
| Điểm phục vụ | 8 | 9 | Hộ lần lượt có 2 / 2 / 2 / 2 / 1 điểm |
| Phòng | 4 | 4 | Mỗi hộ gốc một phòng |
| Dịch vụ | 12 | 15 | 4 ẩm thực, 4 gói, 7 phi ẩm thực/gói dùng category chung |
| Offer | 12 | 15 | Tất cả active |
| Gói FIXED_PACKAGE | 4 | 4 | Đếm theo cấu hình offer |
| Món MENU | 4 | 4 | 2 menu có 2 món. 2 HOST_CHOICE để hộ lên món |
| Sản phẩm | 4 | 4 | Giá tham khảo và liên hệ |
| Tài nguyên / lịch chặn | 0 | 0 / 0 | Có ca fixture riêng theo source và log cũ |
| Khung giờ | 60 | 61 | 61 PUBLIC/OPEN/CONFIRMED, trong đó 60 trong 30 ngày |
| Ảnh tải qua API | Xem dữ liệu seed | 28 | 24 ảnh album/bìa và 4 avatar |
| Banner / bài viết / đánh giá | Không tạo | 0 / 0 / 0 | Đọc đúng endpoint công khai |
| Đơn | 8 | 11 | 10 online, 1 trực tiếp, có dữ liệu API bổ sung |
| Thu / hoàn trực tiếp | Không tạo | 1 | 1 RECEIPT 150.000đ, chưa có dòng ghi hoàn hoặc chi hộ |
| Giao dịch Mock | Xem manifest | 9 | 9 receipt DEMO/MOCK/APPLIED; không có lệnh tiền ra |
| Hồ sơ hợp tác | 4 | 4 | 4 NORMAL, thông tin nhận tiền đã xác minh trong Mock |

## Đơn theo trạng thái gốc

| Nguồn | Trạng thái DB | Số lượng |
| --- | --- | --- |
| OFFLINE | CONFIRMED | 1 |
| ONLINE | CANCELLED | 1 |
| ONLINE | CONFIRMED | 4 |
| ONLINE | EXPIRED | 1 |
| ONLINE | PENDING | 3 |
| ONLINE | REJECTED | 1 |

Có 1 yêu cầu hủy đang mở. CANCEL_REQUESTED suy ra cho màn hình, không cộng như đơn mới. Đã khớp 8/8 booking gốc bằng công thức mã nội bộ và khóa theo kịch bản của seed. Ba đơn phát sinh gồm hai ONLINE PENDING và một OFFLINE CONFIRMED. Manifest gốc giữ trạng thái lúc seed; trạng thái hiện tại đã thay đổi do thời gian và thao tác thử.

[Toàn bộ bảng và số lượng](evidence/table-counts.csv) · [Trạng thái, kiểm tra chất lượng](evidence/inventory.json) · [Mẫu đã bỏ dữ liệu nhạy cảm](evidence/sample-sanitized.json) · [Ví dụ bản ghi lấy từ API công khai](evidence/public-record-examples.json) · [Manifest gốc đã tối giản](evidence/nepquality-original-sanitized.json).
