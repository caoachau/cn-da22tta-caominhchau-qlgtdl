# Nghiệm thu thiết kế và lập kế hoạch kiểm thử sử dụng

| Mã | Bài thử | Điều kiện đạt khi triển khai |
|---|---|---|
| U01 | Màn 360, 430, tablet 768 dp, text 200%, giảm chuyển động | Hành động, giá, hạn có thể đọc và chạm. Điều khiển 48 dp, focus nhìn rõ, không che bằng dock hoặc bàn phím |
| U02 | Trình đọc màn hình, keyboard, icon-only, sheet/dialog | Tên ngắn đúng hành động, tránh nhãn lặp, trả focus sau đóng, mỗi trạng thái có chữ. Kiểm Android/iOS thật |
| U03 | Khám phá theo loại và không có dữ liệu | Danh mục chỉ trả đúng loại. Đặc sản liên hệ, bản đồ giữ query, list dùng đúng bộ lọc. Load lỗi giữ từ khóa |
| U04 | Hồ sơ hộ nhiều điểm | Mỗi dịch vụ ghi đúng nơi, mở điểm và chọn nhiều hạng mục cùng nơi từ cùng nguồn |
| U05 | Giỏ một, nhiều hộ; báo giá cũ, hết chỗ, phiên hết hạn, mất phản hồi | Trước gửi số đơn/giữ chỗ không tăng. Sau gửi chỉ nhóm hợp lệ có mã. Nhóm lỗi vẫn giữ. Giá thay đổi xin lại xác nhận; không tạo trùng khi retry |
| U06 | Hành động liên vai trên cùng ID, kèm tranh chấp, đổi lịch và phụ phí | Cùng snapshot/mã, thông báo người cần làm, thời hạn và tiền phù hợp quyền. Không hợp nhất trạng thái tài chính |
| U07 | Tám tình trạng hộ và hộ mới ít kinh nghiệm | Người thử biết bước kế, ai xử lý, nơi sửa và hậu quả. Việc chờ khách không thành nhiệm vụ bắt buộc |
| U08 | Tạo phòng, bữa ăn, trải nghiệm, gói và đặc sản | Form đúng loại, giá/đơn vị, điểm, media, xem lại, giữ nháp phù hợp; chỉ nhận khi đủ nghiệp vụ |
| U09 | Hai lịch và hàng việc hộ | Không nhầm lịch đã nhận với mở bán. Mở từ đúng ID, tồn chỗ, ngày/tuần/tháng, tạm ngưng vẫn xem cam kết. Không bỏ sót đơn cần làm |
| U10 | Trung tâm tiền | Ba mode đúng kỳ, nguồn/mốc, phân biệt tiền trực tiếp/qua Nếp. Lấy số từ API, áp dụng quyền và liên kết chứng từ; không cộng tiền khách trả với tiền hộ nhận |
| U11 | Link cũ, Back, camera và trạng thái lỗi | Đích chuẩn theo ID. Quay lại vị trí cũ, lỗi tải/lưu/quyền có cách tiếp tục. Phiên mới không thấy dữ liệu tài khoản trước |
| U12 | Trình bày hỗ trợ và tin nhắn | Đổi lịch/hủy/xác nhận mở nghiệp vụ có kiểm điều kiện. Lỗi ảnh, unread và quyền bảo toàn |

### Đo sau duyệt

- Chọn nhóm khách mới/khách nhiều dịch vụ và hộ mới/hộ nhiều điểm hay đang nhận đơn. Cho họ thực hiện kịch bản cùng fixture, dữ liệu và điểm vào. Ghi số chạm, thời gian thao tác, lỗi, yêu cầu hỗ trợ, bỏ cuộc và lần chạm lặp. Tách thời gian chờ đối tác khỏi thời gian thao tác.
- Sau từng ca hỏi người dùng đang ở đâu, ai cần làm tiếp, lịch/giá/quyền lợi nào bị tác động, họ sẽ làm gì nếu lỗi. Ghi câu trả lời và sai khác. Đo trước khi tự báo đạt mục tiêu.
- Các kiểm tra tự động trong [prototype-validation.json](evidence/prototype-validation.json) xác minh bản mô phỏng trong Chrome và đóng gói bằng ảnh chụp thực tế của bản thiết kế. Kết quả chưa đại diện cho release Flutter, mô hình tiền thật hoặc hành vi người dùng ngoài khảo sát.
