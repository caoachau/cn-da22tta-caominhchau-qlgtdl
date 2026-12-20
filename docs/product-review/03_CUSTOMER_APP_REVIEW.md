# 03. Rà soát Flutter khách du lịch

Ứng dụng thực dùng `/mobile/` ở máy thử. Các tab là **Khám phá**, **Đã lưu**, **Chuyến đi**, **Tin nhắn**, **Cá nhân**. Các màn chi tiết, chọn lịch, form hồ sơ và chứng từ dùng navigator con hoặc dialog. Menu/bộ lọc động phụ thuộc vai, nguồn tiền và dữ liệu. [Cấu trúc điều hướng](../../frontend/mobile-app/tourism_ui/lib/src/live/app.dart) · [Mục lục Flutter](evidence/json/ui-source-inventory.json)

| Khu vực | Quan sát và kết quả | Giới hạn kiểm chứng |
|---|---|---|
| Vào app, đăng ký/đăng nhập | Đăng nhập tài khoản khách vào đúng khu khách. Flutter Web đăng ký khách, mở hồ sơ có avatar và điểm đầu, Admin duyệt, API trả vai HOUSEHOLD. [Đối chứng](evidence/json/household-onboarding-browser.json) | Chưa có ca thiết bị Android/iOS hoặc khôi phục qua email. |
| Khám phá, tìm kiếm, xem chi tiết | Ảnh thực tế có danh mục phòng cùng định vị hộ. Mở đúng chi tiết rồi thấy giá, đánh giá, vị trí, hỏi lịch riêng, báo sai và CTA đặt. | Fixture cung cấp ít ảnh và điểm đặt bản đồ. Vào map hoặc đường dẫn ngoài không đồng nghĩa xác minh dẫn đường. |
| Lịch và giỏ | CTA **Đặt ngay** mở **Chọn lịch ở**. API availability `available=true`, quote 400.000 đ, thêm giỏ không tạo đơn. Nhóm mixed qua API thử cả phòng và hoạt động. | Lượt thứ hai không gửi giỏ hỗn hợp từ UI, giá 600.000 đ của giỏ hỗn hợp lấy từ ca API. |
| Chuyến đi và đổi lịch | Danh sách mặc định **Cần xử lý**, có **Sắp tới** và lối xem tất cả. Mở đơn xác nhận đúng mã từ Sắp tới. Đơn đã chốt sổ, hoàn đủ và chứng từ có ảnh thực tế. | Trải nghiệm đổi lịch còn lệ thuộc người dùng nhận ra nhóm danh sách. |
| Hủy và phản ánh | DC-000006 hủy, hoàn đủ 400.000 đ vẫn có thể chờ chốt sổ. Chứng từ nêu quyền và giao dịch riêng. Hỏi lịch/nhắn tin có màn riêng. | Ca hoàn, quyết toán và số liệu chỉ thuộc Mock. |
| Hồ sơ | Form riêng có Quay lại và Lưu thông tin. PATCH 200, đọc lại đúng tên, tab Chuyến đi xuất hiện sau khi quay về khu vực chính. | Việc cố định footer trên mọi màn là vấn đề trải nghiệm cần quyết định, không suy diễn từ assertion cũ. |
| Tin nhắn, đánh giá | Tab tin nhắn mở thật. API hai phía thấy cùng tin, người ngoài bị chặn. Review sau hoàn thành rồi Admin duyệt, hộ phản hồi và Admin duyệt tiếp. | Số chưa đọc và CTA cần kiểm thêm trên thiết bị, đặc biệt khi quay lại từ nền. |

**Loading/empty/error/retry.** Trang nhóm Chuyến đi có trạng thái trống theo nhóm. Chọn phòng phân biệt đang kiểm, hết chỗ, vượt sức chứa và thử lại khi lỗi. DataForm khóa tác vụ trong lúc lưu và hiển thị lỗi trong form. Chưa thử ngắt mạng trên mọi màn. [Loading và xử lý lịch phòng](../../frontend/mobile-app/tourism_ui/lib/src/live/bookings.dart:404) · [Chuyến đi](../../frontend/mobile-app/tourism_ui/lib/src/live/customer_workspace.dart:599)

[Ảnh khách](evidence/SCREEN_INDEX.md#khách) · [Đối chứng PR-01 đến PR-03](evidence/json/manual-triage.json) · [Biên bản lỗi](10_BUG_AND_GAP_REGISTER.md)
