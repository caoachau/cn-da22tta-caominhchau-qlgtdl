# Kiểm kê giao diện Nếp.

Commit `a8a869b0159aa1117fe028e0d5742f364680c83a`. Hai app Flutter phiên bản `1.0.0+1`, React Admin `0.1.0`. Khảo sát Chrome với API Mock, MySQL cô lập và dữ liệu thử tổng hợp. Bảng bao quát các điểm vào tìm thấy từ mã runtime và ứng dụng. Tình trạng có ảnh trực tiếp, trace hay chưa tái hiện được xem trong [chỉ mục ảnh](09_SCREENSHOT_INDEX.md).

| Vai trò · nhóm | Màn hình, lớp phủ và thao tác | Vị trí mã |
|---|---|---|
| Khách · bắt đầu | Khám phá vãng lai, xác thực, đăng ký, nhập/hiện mật khẩu, lỗi trường, cổng đăng nhập khi mở giỏ, thông báo, Chuyến đi và Tin nhắn. Welcome có widget riêng, kiểm điểm vào của build. | app.dart, authentication.dart, guest_welcome.dart, customer_workspace.dart |
| Khách · Khám phá | Header tìm kiếm, địa phương, bộ lọc, sắp xếp, bản đồ, banner, danh mục, nổi bật, tìm hộ và danh sách điểm. | discovery_pages.dart, map_page.dart, live_header.dart |
| Khách · Nội dung | Hồ sơ hộ, điểm, ảnh, chia sẻ, liên hệ, nội dung khác của hộ, bài viết, danh sách và chi tiết phòng, ẩm thực, trải nghiệm, dịch vụ bổ trợ, gói, sản phẩm. Xe và hướng dẫn phụ thuộc danh mục và dữ liệu. | customer_pages.dart, detail_booking_pages.dart, reference_widgets.dart |
| Khách · Đã lưu | Tab, lọc theo loại, lưu/bỏ lưu, mở chi tiết, danh sách trống. | customer_pages.dart, customer_support.dart |
| Khách · Phòng | Đặt ngay, lịch nhận/trả, số khách, kiểm giá, thêm phòng, thiếu chỗ. | bookings.dart, public_calendar.dart |
| Khách · Dịch vụ | Phương thức bán, lịch, tăng giảm khách/số lượng, thực đơn/để hộ lên món, lưu ý ăn uống, dự toán, hỏi hộ khi chưa có lịch. | bookings.dart, customer_pages.dart, requests.dart |
| Khách · Giỏ | Nhóm theo hộ, chỉnh/xóa, báo giá, liên hệ, điều kiện, voucher, gửi, trang kết quả và phục hồi thao tác. | bookings.dart, recovery.dart, operation_journal.dart |
| Khách · Chuyến đi | Cần xử lý, Sắp tới, Hôm nay, Yêu cầu, Lịch sử, tất cả đơn, xem ngày. Chi tiết, giữ chỗ, thanh toán, xác thực, phục vụ, đổi lịch, bổ sung, hoàn thành, đánh giá, hủy, hoàn, chứng từ, tranh chấp. | customer_workspace.dart, bookings.dart, booking_fulfillment.dart, booking_outbound.dart, proposals.dart |
| Khách · Hỗ trợ và cá nhân | Tin nhắn, đính kèm, đối chiếu đơn, unread, yêu cầu riêng, phản ánh, Activity Center, thông báo. Hồ sơ, sửa, đăng xuất, đăng ký hộ, xem kết quả xét duyệt. | requests.dart, host_chat.dart, customer_workspace.dart, account_pages.dart |
| Hộ · Gia nhập | Xác thực, hồ sơ và điểm đầu, địa chỉ theo cấp, vị trí, ảnh, xem lại, gửi, chờ/duyệt/cần bổ sung. Điều kiện hợp tác, tài khoản nhận tiền, kỳ phí và thanh toán Mock. | authentication.dart, management.dart, address_input.dart, information.dart, host_cooperation.dart |
| Hộ · Tổng quan | Việc cần làm, đơn cần xác nhận, chờ khách đến, đang ở, trả phòng, phục vụ, yêu cầu, thông báo và lối tắt kinh doanh. | account_pages.dart, host_business.dart |
| Hộ · Đơn | Danh sách, Yêu cầu riêng, lọc, ghi đơn trực tiếp, chi tiết. Đồng ý/từ chối, thanh toán, khách đến/trễ/vắng, kết quả từng hạng mục, phục vụ một phần, đề xuất, hủy, tranh chấp. | host_workspace.dart, bookings.dart, requests.dart, booking_fulfillment.dart, offline_booking.dart, proposals.dart |
| Hộ · Lịch | Ngày/Tuần/Tháng, bộ lọc, quản lý khung, đồ dùng, tạm ngưng, sức chứa, thời gian, xem lại, mở bán/đóng/hủy/lưu trữ theo điều kiện. | host_business.dart, calendar.dart |
| Hộ · Dịch vụ | Phòng, ăn uống/trải nghiệm/gói, sản phẩm và đồ dùng. Quản lý danh sách, lọc, tạo/sửa, ảnh bìa/thứ tự, điểm, giá, phương thức bán, duyệt, công khai, lịch, lịch sử, xóa/lưu trữ/khôi phục. | host_workspace.dart, management.dart, definitions.dart, media.dart, common.dart |
| Hộ · Quản lý | Hồ sơ, điểm, bài viết, xem trang công khai, đánh giá, cài đặt, hướng dẫn. Tài chính qua Nếp, giải ngân/công nợ, phí, hợp tác/gia hạn, Voucher, báo cáo và chi phí, sổ thu và hoàn tiền. | host_workspace.dart, host_content.dart, booking_outbound.dart, host_cooperation.dart, host_vouchers.dart, host_business.dart |
| Admin · Quản trị | Sidebar, tổng quan, chuông, hồ sơ hộ/điểm/phòng/dịch vụ/sản phẩm, các tab duyệt, phiên bản, xem ảnh và chi tiết, tài khoản/khóa/xóa, đơn/sổ, phản ánh, danh mục, banner, bài viết. | App.jsx, pages.jsx, Bookings.jsx, Complaints.jsx, HomeBanners.jsx, ArticleReviews.jsx, MediaGallery.jsx |
| Admin · Tài chính | Tổng quan, tiền vào, quyết toán, hoàn, chi, nợ, đối soát, chi phí, báo cáo, tranh chấp/xác minh, hợp tác, chính sách, voucher. Lọc, phân trang, chứng từ, modal. | FinancePages.jsx, FinanceConsole.jsx, FinanceDashboard.jsx, OutboundFinance.jsx, BookingFulfillment.jsx |

Flutter dùng Navigator và tab nội bộ. Nhiều màn hình giữ chung URL gốc. File Flutter ở `frontend/mobile-app/tourism_ui/lib/src/live`, file React ở `frontend/admin-web/src`. [Kiểm kê chi tiết class, lớp phủ, chuỗi điều khiển và vị trí mã](evidence/source-ui-inventory.tsv).
