# F3 · Điều chỉnh và mục chờ duyệt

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
