# Kết quả kiểm prototype vòng 2

Kiểm Chrome với prototype cục bộ và ảnh, font đóng gói. Các kiểm tra này xác minh thao tác và bố cục mẫu. Tiêu chí nghiệm thu triển khai gồm kiểm API/Flutter/React, thiết bị thật và dữ liệu runtime, nằm ở bước sau phê duyệt. [Kết quả máy đọc và thao tác](evidence/prototype-v2-tests.json).

| Kịch bản | Kiểm tra |
|---|---|
| Giỏ hai phòng + một trải nghiệm | 14 thao tác, 0 Quay lại. Kiểm đủ ba hạng mục, một lần đồng ý điều kiện, gửi sau kiểm. Mở hiện trạng baseline 22 thao tác, 5 lần Quay lại |
| Giỏ nhiều hộ | Hai tổng theo hộ, một lần gửi chỉ tạo kết quả mẫu cho đúng nhóm. Nhóm còn lại tiếp tục trong giỏ |
| Sửa, đổi giá và mất phản hồi | Ngày nhận/trả của dòng sửa giữ chính xác. Giá cũ/mới xuất riêng. Nút gửi vô hiệu trước khi chọn giá mới và đồng ý lại. Khi mất phản hồi buộc đối chiếu, giữ chưa xác định đến khi đọc được kết quả mẫu |
| Điều hướng theo ID | Cùng DC-000002 từ Tổng quan, Thông báo, Tin nhắn và Đơn đặt đọc cùng nội dung. Lịch mở đúng DC-000001 theo ngày, quay về 19/12 trong tháng. Header và đích tài khoản hộ/khách được kiểm |
| Biểu mẫu | MENU, nhiều ảnh, chọn bìa/đổi thứ tự, lỗi gửi và sửa lại không mất tên/món/ảnh. Sang phiên bản Chờ duyệt sau thao tác mẫu |
| Lịch | Ngày, tuần, tháng render ngày thực. Đổi chế độ giữ ngày chọn. Tháng có số sự kiện/tín hiệu và danh sách. Khung nhận khách có đã đặt, giữ và còn lại; tạm ngưng ở ngày tương ứng |
| Tiền | Tổng hợp hiển thị hai nguồn với giá trị khác 0, kỳ và mốc số dư. Chuyển Trực tiếp/Qua Nếp. chỉ hiển thị nhóm thuộc nguồn. Đồ thị hiển thị số và nhãn |
| Trạng thái đơn | 20 tình huống khách và 10 tình huống hộ được mở và chụp, gồm một tổ hợp đã hoàn thành và đang chờ hoàn một phần |
| Độ rộng, bàn phím và chữ | Khám phá, Chuyến đi, Tổng quan, Lịch, Tiền, form: 360, 390 và 430 px, có 5 mục điều hướng, kiểm không tràn khung ngang và Tab có focus. Phóng chữ mẫu ở Lịch. Screen reader native và kiểm Unicode/độ tương phản trên Flutter thật cần vòng triển khai |

### Đếm thao tác so với baseline

| Hành trình | Baseline | V2 thực đo ở prototype | Điều kiện đối chiếu |
|---|---:|---:|---|
| Hai phòng + một trải nghiệm cùng hộ | 22 | **14** | Bắt đầu từ Khám phá → Lưu trú và kết thúc khi gửi. Cùng hai phòng, một trải nghiệm và 2 khách. V2 chọn nhanh, dùng lại ngày, giờ mặc định và số khách đã gợi ý. Nếu đổi ngày hoặc tăng số người, đếm thêm mỗi thao tác |
| Tạo và mở bán dịch vụ | 13 | **9** | Đo hai đoạn, 4 thao tác tạo và gửi, 5 thao tác mở lại nhóm dịch vụ, vào nội dung đã duyệt, thiết lập, xem lại và mở. V2 truyền sẵn dịch vụ và điểm. Khoảng chờ Admin không tính, đoạn hai dùng trạng thái đã duyệt của nội dung mẫu có sẵn |
| Thử lỗi giỏ / điều chỉnh và các điểm vào khác | Ghi theo báo cáo trước | Đối chiếu tính đúng trạng thái | Không dùng số chạm của nhánh lỗi thay mục tiêu của luồng chuẩn |

Baseline lấy từ `docs/ui-ux-review/08_INTERACTION_AUDIT.md`, kiểm trace ở commit nền. Bài đo V2 ghi riêng chạm/chọn/xác nhận, trường nhập và thời gian chờ. D07 ưu tiên hai kịch bản trên. Kết quả chưa chứng minh thời gian thực, tác động tới tỷ lệ hoàn thành hoặc hiệu năng API. Nên thử lại khi người dùng chọn giá trị khác mặc định và trên ít nhất một thiết bị thật mỗi vai.
