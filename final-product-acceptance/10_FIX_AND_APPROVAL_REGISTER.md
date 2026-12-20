# F3 · Điều chỉnh và mục chờ duyệt

## Source Freeze · F3.2-P03-01

Sửa tại `host_cooperation.dart`. Khi người dùng quay lại từ Hợp tác và gia hạn, kiểm `mounted` trước khi làm mới. Callback `setState` dùng thân đồng bộ để gán `Future` cho `FutureBuilder`. Trạng thái, thao tác hợp tác và các yêu cầu API giữ theo luồng hiện có.

Rà cùng màn hình xác nhận các callback từ kết quả tải về đã kiểm `mounted`. Mẫu gán `Future` bằng callback dạng biểu thức cũng xuất hiện ở đường quay lại từ Tài chính và giải ngân trong `booking_outbound.dart:657`. Đây là phát hiện khi đọc mã ở đường khác, chưa có ca tái hiện UI riêng trong đợt này. [Danh sách lỗi và phạm vi](09_BUG_REGISTER.md)

## F3.2 · Giải ngân Admin

- Trước sửa, màn Quyết toán liệt kê đơn chưa chốt. Tổng quan tài chính đã có số dư từ báo cáo máy chủ và đường mở danh sách lệnh theo trạng thái. `outbound-balances/payout` chỉ trả khoản dương đã quyết toán và bỏ qua tranh chấp. Giao diện chọn nhiều khoản tồn tại trong bảng điều hướng nhúng cũ, còn mục Giải ngân thực tế chỉ mở danh sách lệnh.
- Sau sửa, trang Giải ngân có danh sách khoản chờ với người được hưởng, quyết toán, số dư và lý do vướng. Hộ và đơn được giữ khi đi từ chi tiết quyết toán. Tổng quan dùng chỉ tiêu phải trả hộ từ báo cáo hiện có. Danh sách lệnh giữ các bộ lọc và thao tác điều phối cũ.
- Bổ sung API đọc danh sách, xem lại và tra kết quả bằng khóa yêu cầu. Xem lại và lập lệnh kiểm tra trên cùng dữ liệu nghiệp vụ. Máy chủ so khớp tài khoản, quyết toán và số dư đã xem trước khi giữ tiền. Lệnh đã tạo dùng cùng khóa khi đối chiếu lại sau sự cố. Trình duyệt chỉ lưu mã giao dịch yêu cầu và mã hộ/đơn trong phiên, tài khoản người nhận hiển thị bốn số cuối.
- Tái sử dụng cơ chế giữ tiền, idempotency, khóa giao dịch và kiểm quyền hiện hành. API tạo lệnh của phiên bản cũ và scheduler tiếp tục dùng được. Không phát sinh migration hoặc thay đổi công thức tài chính.

## F3.1 · Cập nhật khắc phục

| Mã | Sửa tại commit F3.1 | Kiểm chứng |
|---|---|---|
| F3-P02-01 | Sửa chuỗi tiền tố giá ở thẻ dịch vụ. Công thức và giá API giữ theo dữ liệu nghiệp vụ. | Hiển thị “Từ 134.000đ” ở H05. [Flutter 360 px](evidence/f31/h05-services-360.png) |
| F3-P02-02 | Đưa nút Lịch xuống trong chính thẻ khi không đủ chiều ngang, giữ đường mở lịch. | Nhãn “Đang cung cấp” đầy đủ và nút Lịch mở đúng màn ở 360, 390 và 430 px. [JSON](evidence/f31/demo-ui.json) · [390 px](evidence/f31/h05-services-390.png) · [430 px](evidence/f31/h05-services-430.png) |
| F3-P02-03 | Giữ giá đã thấy hoặc vừa xác nhận riêng cho từng hộ. Refresh cập nhật giá hiện hành và yêu cầu xác nhận lại. Giá tham chiếu đổi khi khách đồng ý. | Widget kiểm 400.000 → 450.000 qua hai lần refresh thủ công, sau đó thử 450.000 → 480.000. Chrome kiểm cảnh báo vẫn hiện qua các lần làm mới và khóa gửi trước khi xác nhận. [Log widget](evidence/f31/flutter-tourism_ui.log) · [Ảnh Chrome](evidence/f31/quote-change-visually-confirmed.png) |
| F3-P02-04 | Gán Future tải lại nháp trong callback đồng bộ của setState. Giữ kiểm mounted và phiên. | Playwright gửi hồ sơ, tạo phòng/dịch vụ, mở lịch và kiểm khách thấy phòng công khai. Assertion lỗi trình duyệt đạt. [Log](evidence/f31/mock.log) |

## Quyết định và minh chứng F1–F3 trước sửa

| Mục | Phạm vi | Trạng thái / ảnh hưởng |
|---|---|---|
| Dữ liệu BN04 | Tạo qua API Admin trong schema demo chuẩn, URL HTTPS, ngữ cảnh/ảnh thật có ghi công | Đã tạo và thực hiện lượt đọc lại idempotent. Kiểm CTA công khai sau 19/12. |
| Nội dung H05-S05 | Thay tiêu đề bị lặp bằng revision được Admin duyệt trong schema demo | Đã sửa, không động giá offer. |
| Tài sản biên tập | Hai WebP nhỏ từ nguồn đủ quyền | Đã bổ sung hai bản duy nhất, giữ trong thư mục bàn giao. |
| Script rà thử | Lấy token tuần tự, định vị theo giao diện thật, tách fixture E2E. | Đã xử lý ở dữ liệu và test. Log thất bại ban đầu còn trong bằng chứng. |
| F3-P02-01 | management.dart của Flutter hộ, chuỗi định dạng tiền trên thẻ | Chờ duyệt. Chỉnh chuỗi hiển thị, giữ kiểm giá trả từ API. |
| F3-P02-02 | management.dart của Flutter hộ, chiều rộng vùng nhãn trên thẻ | Chờ duyệt. Chỉnh đúng nhãn của thẻ ở viewport nhỏ. |
| F3-P02-03 | bookings.dart của Flutter khách, cách giữ giá cũ khi refresh quote | Chờ duyệt. Đề xuất giữ giá khách đã xem tới khi đồng ý lại. Giữ quy tắc quote token, idempotency và reset chữ ký đồng ý. |
| F3-P02-04 | management.dart của Flutter hộ, setState khi trở về màn xem lại | Chờ duyệt. Gán Future trong callback đồng bộ, kiểm lại quay về sau chuẩn bị, cập nhật bản nháp và lần gửi Admin. |

Nếu được duyệt lỗi P2, kiểm lại H05 ở 360/390/430, trạng thái/giá, nút Lịch và số tiền API. Sau đó kiểm riêng việc thay giá khi giỏ đang mở và hai cách làm mới báo giá. Các mục F3 thuộc mã ứng dụng giữ ở trạng thái chờ. [Tái hiện](09_BUG_REGISTER.md)
