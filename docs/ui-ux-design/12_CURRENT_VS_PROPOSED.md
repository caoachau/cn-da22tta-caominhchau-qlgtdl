# Hiện trạng, nguyên nhân và phương án

Ảnh nguồn của từng nhóm ở [chỉ mục trước–sau](16_VISUAL_INDEX.md). Các tên C/H tham chiếu tới đặc tả từng màn.

| Nhóm | Hiện trạng và nguyên nhân | Phương án ưu tiên · sơ đồ và mẫu | Điều kiện nghiệm thu và kỹ thuật |
|---|---|---|---|
| 01 Nền tảng chung | App bar, tab và nhãn trạng thái không nhất quán giữa màn chính/con. Một nút có thể đọc nhãn lặp hoặc cả thông tin thẻ | Shell theo ngữ cảnh, token, mẫu thẻ/biểu mẫu/điều khiển. Wireframe C01, C11, H05 và H12 | Điều hướng và tên đọc đúng, 48 dp, có focus. Frontend dùng API hiện hành |
| 02 Khám phá | Nhiều thẻ trang đầu, tên nhóm và hero/các lối tắt khó phân cấp. Có danh mục đưa sang mục gần nhất | Giới hạn nhóm/thẻ, tìm–bản đồ chung context, hồ sơ hộ là điểm chọn nhiều dịch vụ. C01–C07 | Mỗi thẻ đúng loại và điểm. Xem chênh dữ liệu phân loại trong kế hoạch |
| 03 Giỏ | Mỗi lần thêm lại mở giỏ, buộc quay qua nhiều lớp. Hai phòng và trải nghiệm mất 22 thao tác | Sheet phản hồi, chọn tiếp tại nguồn, một giỏ nhóm hộ và kiểm trước gửi. C08–C10 | Chỉ gửi mới giữ chỗ. Giá đổi hỏi lại, trạng thái từng hộ độc lập |
| 04 Chuyến đi | Hai danh sách tìm đơn, link sang phiên bản khác nhau. Trạng thái tổng dễ che việc cần làm | Một Chuyến đi, chi tiết có trạng thái thành phần, yêu cầu chính thức tách hội thoại. C11–C17 | Cùng ID từ mọi nguồn. Tìm toàn bộ theo tên cần duyệt phạm vi |
| 05 Gia nhập và Tổng quan | Việc cần làm đang trộn thông tin thiết lập và vận hành; người chờ duyệt khó biết bước kế | Tiến độ 8 tình trạng, màn việc ưu tiên theo hạn/người, thiết lập tại đúng vị trí. H01–H05 | Dữ liệu tính theo quyền và thời gian. Trạng thái thiếu xác định có lối kiểm lại |
| 06 Dịch vụ | Form dùng chung nhiều mục, tạo xong lại tìm lịch, nội dung đã duyệt dễ bị hiểu là mở bán | Theo nhóm kinh doanh, tóm tắt điều kiện, form phù hợp, sẵn service/điểm khi mở lịch. H06–H09 | Kiểm đúng hợp tác, nội dung, điểm, offer, sức chứa và lịch theo loại |
| 07 Lịch và đơn | Thẻ khung giờ và cam kết cùng lịch, mã OPEN lộ ra. Nhiều điểm tới cùng nghiệp vụ nhưng ngữ cảnh không thống nhất | Lịch phục vụ/mở bán riêng, màn ngày/tuần/tháng và hàng ưu tiên, một chi tiết đơn hộ. H10–H15 | Không trùng nhóm chính, không mất cam kết, đọc rõ điểm/nguồn |
| 08 Kinh doanh | Ba điểm truy cập tiền và báo cáo cạnh nhau nhưng khác kỳ/nguồn, khó đối chiếu | Một trung tâm với Tổng hợp/Qua Nếp./Trực tiếp, giữ số dư/kỳ/căn cứ và chứng từ. H16–H20 | Báo cáo đúng API, không cộng khoản khách đã trả vào tiền hộ đã được chi |

## So sánh lựa chọn thiết kế

| Tình huống | Phương án cân nhắc | Lựa chọn |
|---|---|---|
| Sau thêm hạng mục | Toast có một nút ít che nhìn nhưng biến mất. Sheet nhỏ cung cấp hai đường rõ, thêm một lần chọn | Sheet ngắn với Chọn tiếp/Xem giỏ, đóng sheet cũng tiếp tục. Giỏ luôn có chỉ báo |
| Lịch hộ | Hai tab dưới riêng tăng vị trí. Hai chế độ trong tab Lịch giữ năm tab và ngữ cảnh | Hai chế độ ở đầu tab, ngày/tuần/tháng cho cả hai |
| Tiền | Một số tổng dễ hiểu nhưng gộp sai khái niệm; ba trang độc lập khó tìm | Một trang có ba chế độ, đọc nhãn và nguồn cạnh giá trị |
| Form dài | Wizard nhiều màn dễ rơi ngữ cảnh; một form dài khó biết bước | Một form thích ứng theo loại, nhóm mở rộng và màn xem lại trước thao tác quan trọng |

## Mục tiêu số thao tác

Điểm bắt đầu, số hạng mục, khả dụng, trường được điền sẵn và hướng đi cần ghi lại để đối chiếu. Chạm tính mở, chọn, tích, xác nhận. Nhập và cuộn đo riêng. Số dưới đây là mục tiêu thiết kế, dựa trên baseline 11 hành trình.

| Hành trình | Hiện tại | Mục tiêu | Cách đạt và điều kiện so sánh |
|---|---:|---:|---|
| Đặt một phòng | 7 | 5–7 | Từ Lưu trú, chọn đúng phòng, ngày mặc định, kiểm và giữ xác nhận. Nếu đổi cả hai ngày ghi riêng |
| Đặt hai phòng + trải nghiệm | 22 | 12–16 | Kịch bản dự kiến 14–16 từ Khám phá có danh sách/phạm vi tương đương. Vào nhóm (1), với mỗi mục chọn và thêm (6), tăng người ở các mục cần (tối đa 3), chọn tiếp hai lần (2), xem giỏ/kiểm/tích/gửi (4). Dùng ngày và slot mặc định hợp lệ; có mở chi tiết từng mục thì đo riêng |
| Tìm lại đơn | 3 | 2–3 | Vào Chuyến đi rồi mục cần hoặc chọn nhóm, mở thẻ |
| Đổi lịch | 11 | 6–9 | Từ cùng Chuyến đi, gửi đề nghị, sau phản hồi vào Cần xử lý và xác nhận tại cùng chi tiết |
| Đăng ký hộ | 9 + ảnh | 7–9 + ảnh | Từ Cá nhân, đủ thông tin, nút mở trực tiếp, vẫn xem lại trước gửi |
| Tạo và mở bán | 13 | 8–10 | Mở lịch từ chi tiết đã duyệt, giữ dịch vụ/điểm; tính hai đoạn như baseline |
| Thiết lập lịch | 7 | 4–5 | Từ Lịch và ngữ cảnh đã chọn; giữ xem lại và mở hợp lệ |
| Xác nhận đơn | 3 | khoảng 3 | Mở thẻ, mở xác nhận và xác nhận |
| Xem khoản được nhận | 2 | 1–2 | Nút nhanh trên Tổng quan hoặc đi qua Quản lý |
| Xác nhận hoàn thành | ≥4, ước lượng | Giữ bước đối chiếu | So điểm vào cùng trạng thái; đo riêng sau triển khai |
| Đón và phục vụ | ≥6, ước lượng | Theo số hạng mục | Xem số lần quay màn và có bỏ sót kết quả hay không |

[Tiêu chí đo và bài thử](13_USABILITY_AND_ACCEPTANCE_CRITERIA.md)
