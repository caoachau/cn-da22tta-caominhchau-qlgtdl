# Trạng thái, giới hạn và enum nghiệp vụ tiêu biểu

| Miền | Giá trị hoặc điều kiện đã có | Ghi chú |
|---|---|---|
| Vai | CUSTOMER, HOUSEHOLD, ADMIN | Vãng lai không là row users |
| Tài khoản | ACTIVE / BLOCKED / trạng thái xóa trong API | Luồng auth đối chiếu role và session |
| Kiểm duyệt | DRAFT, PENDING, APPROVED, REJECTED; thu hồi tại root hộ | Nội dung công khai qua published_revision_id |
| Cung cấp / hiển thị | AVAILABLE/PAUSED/RETIRED; VISIBLE/HIDDEN | Slot dùng PUBLIC/PRIVATE riêng |
| Offer | PER_PERSON, PER_GROUP, PER_TRIP, FIXED_PACKAGE, PER_HOUR, PER_UNIT; SHARED/EXCLUSIVE; MENU/HOST_CHOICE | Phòng PER_NIGHT, sản phẩm giá tham khảo |
| Lịch | DRAFT/OPEN/CLOSED/CANCELLED; AWAITING_CONFIRMATION/CONFIRMED/UNAVAILABLE | Visibility, readiness, sales và archive độc lập |
| Tài nguyên | SINGLE/POOL; SESSION_SHARED/PER_BOOKING_QUOTA | Quy tắc SHARED_ONCE/PER_PERSON/PER_GROUP/PER_UNIT/FIXED |
| Booking | PENDING, CONFIRMED, REJECTED, EXPIRED, CANCELLED, COMPLETED; ONLINE/OFFLINE | CANCEL_REQUESTED được dẫn xuất từ yêu cầu mở. Tiến độ phục vụ độc lập |
| Sổ trực tiếp | RECEIPT, REFUND_AGREEMENT, REFUND_ADJUSTMENT, REFUND | Số tiền nguyên VND. Khoản điều chỉnh có quy tắc riêng |
| Đánh giá | Kiểm duyệt review và reply độc lập | Chỉ công khai đã duyệt và đủ trạng thái thuê/đơn |
| Hồ sơ tài chính | Nguồn/intent/receipt/settlement/outbound có state riêng | Xem enum/check thực tế trong mysql-schema.json và router. Demo chỉ ghi nhận DEMO/MOCK |
| Hợp tác | operation_status riêng với trạng thái hiệu lực | Xem profile, terms, agreement, invoice, kỳ thu để tính trạng thái |
| Phản ánh | Hộp xử lý và tranh chấp có trạng thái theo hành động | Quyền truy cập theo người gửi/đối tượng/Admin |
| Voucher | sponsor thuộc hộ/nền tảng; kind/giá/ngân sách/hạn từ schema | Không suy quyền hưởng từ voucher_code, đọc quote/usage |

Các cột ID thường là BIGINT UNSIGNED, truyền qua API dưới dạng chuỗi theo OpenAPI. DECIMAL(15,0) lưu tiền nguyên VND; báo cáo có nơi biểu diễn số tiền chuỗi. DATETIME/TIMESTAMP lưu ngày giờ trên cơ sở UTC; UI và seed quy đổi giờ Việt Nam. Cột JSON giữ chi tiết nội dung và snapshot. Xem [từ điển](../03_DATA_FIELD_DICTIONARY.md) và [CHECK vật lý](../02_DATABASE_AND_RELATIONSHIPS.md).