# Quan sát UI/UX và phần chưa kiểm chứng

Mức «quan sát» là điểm đọc thấy trong ảnh, snapshot ngữ nghĩa hoặc phim trace. Mức «mã nguồn» xác nhận có điểm gọi. Trạng thái «chưa kiểm chứng» dành cho tổ hợp điều kiện chưa có dấu vết đủ rõ trên bản chốt.

| Mã | Quan sát | Tác động và nguồn |
|---|---|---|
| UI-01 | Một số thao tác xuyên tab phải quay nhiều lớp. Khi ở chi tiết, Flutter ẩn thanh dưới và điều hướng qua nút Quay lại. | PR-01 có 5 lần Quay lại trong một giỏ hỗn hợp, từ giỏ và màn chọn về danh mục. Xem bảng đo và ảnh trace 01. |
| UI-02 | Khách gặp hai bề mặt Chuyến đi. Có nhóm Cần xử lý/Sắp tới/Yêu cầu/Lịch sử, đồng thời có Chuyến đi của tôi với bộ lọc Tất cả đơn. | Người tìm theo mã phải biết vào nhóm phù hợp hoặc mở danh sách thứ hai. Hai màn có tên gần nhau. |
| UI-03 | Một số nhãn tiếp cận lặp «Quay lại Quay lại» hoặc ghép tiêu đề, giá và trạng thái vào một nút dài. | Snapshot của giỏ/đơn, trang lịch và chi tiết. Khi tìm theo nhãn hoặc nghe trình đọc màn hình, nhiều nút chứa cả phần thông tin dài. |
| UI-04 | Một số thẻ lịch hộ hiển thị trạng thái `OPEN` trong giao diện tiếng Việt và có cả tên dịch vụ, điểm, tồn chỗ, trạng thái trên cùng thẻ. | Ảnh Lịch tuần. Từ thẻ tương tự người dùng phải phân biệt bản ghi khung giờ và bản ghi khách đã đặt. |
| UI-05 | Thẻ bữa ăn mẫu xuất hiện dưới nhãn «Trải nghiệm» trên phần giới thiệu chi tiết và «Đặt món» tại dòng phân loại. | Ảnh bữa cơm nhà theo mùa. Tên phân loại đứng cạnh phương thức bán, gây khó phân biệt loại chính. |
| UI-06 | Hộ thấy Tài chính và giải ngân, Sổ thu và hoàn tiền, Báo cáo và chi phí trong cùng Quản lý. | Mỗi điểm vào mở dữ liệu phạm vi khác nhau. Tên và số tiền cần được đọc trong bối cảnh từng màn. |
| UI-07 | Admin giữ mục điều hướng trong React state, phiên đăng nhập trong bộ nhớ trang. | Tải lại bắt đầu từ đăng nhập. Các màn Admin chủ yếu chung URL gốc; trong bàn giao phải tra theo nhãn Sidebar, không chỉ theo URL. |
| UI-08 | Widget Welcome tồn tại trong nguồn, nhưng tham số `showWelcome` trên LiveShell không được dùng để dựng trang Welcome ở điểm vào Flutter hiện tại. | Mở khách vãng lai vào Khám phá. Kiểm `live/app.dart` và `guest_welcome.dart`. |
| UI-09 | Mục hướng dẫn đi qua catalogue. Với demo đang dùng, nhóm này dẫn tới nội dung gần nhất trong dữ liệu và chưa có ảnh luồng thuê xe chuyên biệt. | Cần đọc cùng loại nội dung thực tế của bộ lọc và dữ liệu mẫu. |
| UI-10 | Trong mô phỏng lỗi GET, trình duyệt hiện bảng lỗi/tải lại của catalogue. Việc giữ hoặc ngắt GET được thực hiện tại Chrome. | Bằng chứng cho biểu hiện UI ở điều kiện thử, tách với tình huống API thực tự trả lỗi trong vận hành. |

## Bảng kiểm trạng thái và giới hạn

| Trạng thái | Bằng chứng |
|---|---|
| Có dữ liệu và trống | Ảnh chụp từ demo, bộ lọc và trang làm việc. Ví dụ Giỏ, Đã lưu và Đồ dùng. |
| Đang tải, lỗi tải, tải lại | Ảnh có tên fetch-loading, fetch-error, fetch-retry. Hoạt động trong cửa sổ Chrome thử. |
| Lỗi kiểm trường | Đăng nhập gửi trống trên app khách. |
| Lưu/gửi thành công | Trace cho hồ sơ, nội dung, mở lịch, giỏ/giữ chỗ và đổi lịch. Một số ảnh ngay sau lệnh là khung chuyển tiếp, tra các bước liền kề và kiểm thử đã qua. |
| Lưu thất bại nghiệp vụ | Có ảnh mất kết nối khi bấm Lưu thông tin của hồ sơ khách. Chưa chụp lại thất bại nghiệp vụ phía API theo từng loại biểu mẫu. |
| Thiếu điều kiện, chờ, hết hạn, vô hiệu | Cổng đăng nhập, ảnh giỏ có nút vô hiệu, ảnh hết sức chứa, đơn DC-000007 hết giữ chỗ và trace chờ hộ xác nhận. |
| Không có quyền | Có ảnh Admin từ chối tài khoản CUSTOMER của demo Mock và ảnh cổng đăng nhập khách. Chưa kiểm tra từng tổ hợp quyền ở trang nội bộ. |
| Hoàn thành, báo kết quả, một phần, tranh chấp, giải ngân, hoàn tiền | Có ảnh gốc ngày 15/12 trong thư mục tham chiếu. Một số trạng thái chi tiết chưa tái hiện bằng dữ liệu demo tại commit a8a869b. |
| Từ chối hộ, hết hạn hợp tác, khách đến trễ/vắng, hội thoại có ảnh | Có điểm vào hoặc logic hiện điều kiện ở mã. Chưa có đủ ảnh riêng cho mọi tổ hợp trên bản chốt. |
| Thiết bị | Khảo sát Chrome. Kích thước chụp ghi theo từng tệp. Native Android/iOS chưa chạy trong lượt bàn giao UI/UX. |

Trong hai lượt thử chặn lưu, tên của tài khoản khách thử khach1.nepdemo từng được gửi tới môi trường demo. Tên gốc Lan (demo) đã được khôi phục và kiểm lại qua API. Ảnh lỗi lưu được chụp ở lượt chạy offline riêng.

[Chỉ mục ảnh và fixture](09_SCREENSHOT_INDEX.md) · [Nhật ký kết quả và điều kiện chưa tái hiện](evidence/capture-limitations.json)
