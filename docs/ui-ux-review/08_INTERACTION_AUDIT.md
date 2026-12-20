# Đo hành trình và tương tác

Một thao tác chạm tương đương một lệnh click/chọn/tích có thật trong trace hoặc một lần mở nút đã quan sát. Đếm trường nhập theo trường duy nhất, kể cả trường người dùng nhập lại. Ảnh chọn qua file picker tính riêng. Cột màn đi qua đếm nhóm giao diện, kể cả điểm bắt đầu và màn kết quả. Các dòng ghi «ước lượng» là số tối thiểu từ chuỗi giao diện quan sát được. Cử chỉ cuộn, bàn phím hệ thống, thời gian chờ hộ/Admin, lựa chọn mặc định ngoài fixture và các nhánh lỗi có thể làm thay đổi số lần chạm.

| Hành trình | Chạm | Màn đi qua | Trường nhập | Căn cứ và điều kiện |
|---|---:|---:|---:|---|
| Khách tìm và đặt một phòng | 5 + 2 | 6 | 0 | Trace đo 5 bước từ Lưu trú đến Thêm phòng, và 2 bước tích điều kiện/gửi từ giỏ. Tổng là đường ghép theo ngày đề xuất và liên hệ có sẵn. |
| Khách đặt nhiều dịch vụ | 22 | 8 loại màn | 0 | Trace PR-01 có hai phòng, một trải nghiệm, 5 lần quay lại, đổi nhóm danh mục, kiểm điều kiện và gửi. Có màn đi qua nhiều lần. |
| Khách tìm lại đơn | 3 | 3 | 0 | Trace Chuyến đi → Sắp tới → thẻ đúng mã. |
| Khách đổi lịch | 11 | 7 | 1 | Trace Mock có cả hai lượt gửi đề nghị và duyệt phương án. Hộ tham gia qua phiên riêng. |
| Khách xác nhận hoàn thành | ≥4, ước lượng | ≥3 | 0, ước lượng | Từ Chuyến đi qua chi tiết, mở hành động và xác nhận tùy giao diện. Ảnh luồng hoàn thành ngày 15/12. Chưa đo lại toàn bộ trên bản chốt. |
| Hộ đăng ký tham gia | 9 + bộ chọn ảnh | 6 | 7 | Đo từ Cá nhân của tài khoản khách đã đăng nhập đến Gửi Admin duyệt. Chưa cộng thời gian chờ duyệt/kích hoạt. |
| Hộ tạo và mở bán dịch vụ đầu tiên | 6 + 7 | 7–9 | 4 + 4 | Cộng hai đoạn đo riêng trong cùng test. Đoạn tạo dịch vụ đến gửi duyệt, đoạn lịch từ tab Lịch đến mở nhận. Có khoảng chờ Admin. |
| Hộ thiết lập lịch | 7 | 5 | 4 | Trace từ Lịch → Khung giờ → tạo → chọn hoạt động → Xem lại → Mở nhận. |
| Hộ xác nhận đơn | 3 | 3 | 0 | Trace Việc cần làm → thẻ đơn → Xác nhận nhận khách → xác nhận trong dialog. |
| Hộ đón và phục vụ | ≥6, ước lượng | ≥4 | ≥1, ước lượng | Hành trình có xác thực rồi ghi kết quả hạng mục và báo hoàn thành. Ảnh lịch sử cho dữ liệu đang phục vụ. Số hạng mục và nhánh vắng/một phần làm thay đổi số bước. |
| Hộ xem khoản tiền được nhận | 2 | 3 | 0 | Trên bản chốt đi từ Tổng quan → Quản lý → Tài chính và giải ngân. Khoản chờ người dùng có thể lọc theo ngày; fixture hiện tại chưa có dòng giải ngân thực. |

[Chi tiết từng hành động từ trace](evidence/interaction-counts.json) · [Ảnh theo trình tự](09_SCREENSHOT_INDEX.md)
