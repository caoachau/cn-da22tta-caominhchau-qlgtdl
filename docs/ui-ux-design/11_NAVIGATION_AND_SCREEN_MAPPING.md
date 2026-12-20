# Điều hướng và ánh xạ hiện trạng

| Điểm hiện tại | Đích đề xuất | Xử lý |
|---|---|---|
| Khám phá, tìm kiếm từ header hoặc ô tìm, danh mục | C01/C02, lọc cùng trạng thái | Giữ tab, gộp điểm đến kết quả |
| Bản đồ và địa phương | C02/C03 | Dùng chung query, ngày/khu vực khi áp dụng, giữ cuộn |
| Hồ sơ hộ, xem điểm, chi tiết phòng/dịch vụ | C04–C06 | Giữ ID công khai và địa điểm, đổi phân cấp nội dung |
| Đặc sản và bài viết | C07 | Giữ, chuyển CTA theo phạm vi thực tế |
| Chọn phòng/khung giờ sau Đặt ngay | C08 | Dùng sheet hoặc trang ngắn theo độ dài, CTA theo loại |
| Tự mở giỏ sau mỗi lần thêm | C08 → lựa chọn tại nguồn hoặc C09 | Thay luồng, giữ bằng chứng báo giá/điều kiện |
| Giỏ trong header và danh sách booking | C09 | Dùng cùng cart store, đích mở từ header hoặc vừa thêm |
| Chuyến đi, Chuyến đi của tôi, chuyến đã hoàn thành | C11 | Gộp, chuyển bộ lọc từ điểm vào cũ |
| Thẻ Activity, thông báo, Chi tiết đặt chỗ | C12/H13 | Mở đúng bookingId, theo vai và quyền, trả về nguồn |
| Yêu cầu riêng, phương án, hỏi dịch vụ và hủy | C13/H15 | Giữ nghiệp vụ, hiển thị điều kiện trong cùng đối tượng |
| Tin nhắn | C14 và lối hộ vào hội thoại | Giữ threadId, liên kết context và thao tác chính thức |
| Đã lưu, Địa điểm đã lưu trong Cá nhân | C15 | Giữ tab làm nơi chính |
| Cá nhân, đăng nhập, hồ sơ, phản ánh/đánh giá | C16/C17 | Giữ và gom chức năng theo mục đích |
| Hồ sơ hộ + điểm đầu, xác nhận và lịch sử | H01–H03 | Giữ tích hợp, ghi ai đang duyệt |
| Hợp tác và gia hạn | H04 | Giữ điều kiện, chuyển liên kết từ Tổng quan và Quản lý |
| Việc cần làm | H05 | Thích ứng 8 tình trạng và hành động |
| Dịch vụ/phòng/đặc sản, chọn phương thức, ảnh và nơi | H06–H09 | Phân nhóm theo mục đích, giữ lịch sử phiên bản |
| Lịch có booking và khung giờ | H10/H11 | Hai chế độ một tab, giữ bộ lọc chung, phân loại sự kiện |
| Đơn đặt, Yêu cầu riêng, ghi đơn trực tiếp | H12/H15 | Giữ và lọc theo công việc |
| Ghi nhận phục vụ, xác thực, hủy | H13–H15 | Đồng nhất chi tiết và lối vào thao tác |
| Quản lý và các nhóm hỗ trợ | H16/H20 | Giữ, phân nhóm theo mục tiêu |
| Báo cáo và chi phí, sổ thu/hoàn, tài chính và giải ngân | H17–H19 | Gộp điểm truy cập, giữ phương thức tính và nguồn |
| Sidebar, chuông và các trang Admin | Giao diện hiện tại | Chỉ đối chiếu theo ID/mã, quyền và thời điểm |

### Quy tắc triển khai điều hướng

- Một đích chi tiết cho mỗi bookingId và vai. Nguồn đi kèm context trở về, gồm tab, bộ lọc và vị trí cuộn. Mở lại từ thông báo không nhân đôi stack. Khi tham chiếu không còn quyền, về tab phù hợp và cho biết cách tìm lại.
- Ở tab gốc, thanh dưới có năm nút cố định. Trong tác vụ tập trung có dock hành động, Back rõ và khôi phục tab khi trở về. Bấm tab đang chọn ở đích không làm mất bộ lọc nếu người dùng đang xử lý nội dung.
- Các liên kết công khai hiện có tiếp tục nhận tham chiếu theo loại và ID. Chuyển màn nội bộ dùng khoá thiết kế và không cần đổi route chia sẻ. URL hash trong prototype là đường vào bản thiết kế.
- Nếu cần đăng nhập, lưu ngữ cảnh mục tiêu không chứa dữ liệu nhạy cảm, khôi phục khi đúng quyền. Dùng dialog cho xác nhận ngắn, dùng trang có Back cho bố cục dài hoặc cần đọc điều kiện.
- Sau lỗi giữ đầu vào chưa lưu trong phiên cho người dùng sửa. Sau gửi với kết quả chưa rõ, trước khi gửi lại dùng OperationJournal và endpoint kiểm tra. Khi sửa lại báo giá phải cập nhật điều kiện và xác nhận lại.
- Sơ đồ theo vai ở [khách](04_CUSTOMER_INFORMATION_ARCHITECTURE.md) và [hộ](07_HOUSEHOLD_INFORMATION_ARCHITECTURE.md). Admin xem [nguồn khảo sát](evidence/BASELINE.md).
