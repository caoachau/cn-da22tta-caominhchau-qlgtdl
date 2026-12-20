# F2 · Quyền và toàn vẹn dữ liệu

11 kiểm tra API trên dữ liệu thử, gồm khách vãng lai, khách ngoài, hộ ngoài đọc booking/Ledger, khách mở Admin, ID sai, đầu vào số khách sai, bearer không hợp lệ, đối chiếu ba vai và rà trường riêng tư ở hồ sơ công khai. BKD010 có cùng mã, owner, ba hạng mục và 1.050.000 đồng. [HTTP và dữ liệu đối chứng](evidence/api-and-performance.json)

Playwright Admin kiểm quyền CUSTOMER, ảnh riêng của revision và công khai sau duyệt. Nhật ký hồi quy MySQL ghi ca upload tệp, token, khóa tài khoản, giá, reservation, cạnh tranh, thanh toán và báo cáo. Phạm vi là kiểm chức năng trên schema MySQL loopback và Mock. Chưa kiểm thử hết phiên giữa thao tác UI, chạy tải cao hoặc kiểm toán bảo mật độc lập. [Nhật ký hồi quy](11_REGRESSION_RESULTS.md)

| Trường hợp biên | Kênh và kết quả |
|---|---|
| Danh sách trống, chữ tiếng Việt, kích thước nhỏ | PASS UI cho tìm rỗng, loading đã qua và CTA ở 360/390/430. Hai lỗi chữ Flutter hộ được ghi riêng. |
| Ảnh lỗi, trạng thái lỗi mạng, nút thử lại | PASS UI, chặn request ảnh banner và ngắt tạm API trong Chrome. CTA vẫn mở điểm, nút thử lại tải lại Khám phá. [JSON](evidence/browser-boundaries.json) |
| Bấm và nhận trùng, hết hạn, sai chủ thể | Kiểm lượng đơn và idempotency trong TAP; trường hợp mất phản hồi HTTP có ca Chrome riêng. |
| Quote đổi, hết chỗ và giới hạn xe | API thử quote phòng xung đột và thành công ở ngày khác. Hồi quy các chính sách giữ, tài nguyên và sức chứa. Lỗi mất thông báo chênh lệch giá được ghi F3-P02-03. |
| Hộ hết hạn, ID không tồn tại và revision cũ | H10 EXPIRED, endpoint thiếu ID trả 404 và hồi quy token revision cũ. |
| Nhiều tab, mạng thật, request timeout dài và phiên hết hạn giữa thao tác | NOT RUN toàn bộ tổ hợp. Ca mô phỏng ngắt mạng trên Chrome chỉ bao phủ bước Khám phá. |
