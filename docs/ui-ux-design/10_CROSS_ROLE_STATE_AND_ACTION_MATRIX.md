# Trạng thái và hành động liên vai

Nguồn xác định là kết quả chi tiết đơn theo quyền, gồm `booking.status/displayStatus`, `paymentStage/payment`, `fulfillment.stage/actions`, yêu cầu, điều chỉnh, `outbound` và `allowedActions`. Không lấy việc tô nhãn hay `Date.now()` làm căn cứ cho phép giao dịch. Tất cả mốc nghiệp vụ đọc từ API/serverNow và hiển thị giờ Việt Nam. Quyền của Admin tiếp tục theo màn quản trị hiện tại.

**Phần luôn thấy:** mã, đối tác đúng vai, dịch vụ/hạng mục và điểm, giờ, số lượng, tổng giá hiện hành, hành động và người đang chờ. **Phần mở rộng:** phiên bản cam kết, lịch sử, chứng từ, điều khoản và căn cứ. Các cảnh báo giá/hạn/quyền lợi đưa lên trước hành động.

| Tình huống và nhãn | Khách · hành động chính / phụ | Hộ · hành động chính / phụ | Mốc, điều kiện, phản hồi | Admin đối chiếu |
|---|---|---|---|---|
| PENDING · chờ hộ xác nhận | Xem hạn và nội dung / yêu cầu hủy nếu được phép | Xác nhận hoặc từ chối nếu được cấp | Hạn giữ từ API. Khi hộ xác nhận tải lại công việc và phần thanh toán, không suy diễn đã trả | Đơn theo mã, trạng thái nhận |
| Chờ thanh toán trước | Xem hướng dẫn và số cần trả / xem điều kiện | Theo dõi khách trả, xem đơn/điều kiện | Intent còn hạn và `canApply`; trước hạn kiểm đúng mã/số. Quá hạn có trạng thái của API | Giao dịch tiền vào, đối soát |
| Chờ thanh toán còn lại | Xem số còn lại và hạn / chứng từ đã thu | Theo dõi. Check-in chỉ khi được cấp | Giữ nguyên BALANCE_EXPIRED và chính sách gắn với đơn. Xem khoản riêng nếu phát sinh | Tiền, hồ sơ và chính sách |
| Đã xác nhận/Sắp tới | Xem lịch và chỉ đường / đổi hoặc hủy theo quyền | Chuẩn bị, xem lịch / liên hệ, đề xuất | Lịch và điểm theo cam kết. Tiền/khả năng xác thực độc lập | Đơn và lịch đối chiếu |
| Đến thời điểm xác thực | Lấy mã khách đến / hỗ trợ | Nhập mã hoặc ghi ngoại lệ | Xem `issue-code/check-in` trong actions. Có kiểm cửa sổ giờ và đủ tiền, không rêu rao mở sớm. Mã sai/hết hiệu lực không hoàn thành | Xác minh theo quyền |
| Đang phục vụ | Xem các hạng mục và tiến trình / hỗ trợ | Ghi kết quả từng hạng mục / bổ sung khi có quyền | Phần đã phục vụ không bị mất khi ghi mục khác. Nêu phần chưa phục vụ và lý do | Hàng xác minh và minh chứng |
| Đến trễ/Vắng hoặc cần xác minh | Báo đến trễ nếu được cấp / xem phản hồi | Ghi vắng đúng ngưỡng, đối chiếu, gửi minh chứng | Ngưỡng riêng theo chính sách. Chờ Admin xem thì hiển thị, chưa kết luận trạng thái tiền | Xác minh và tranh chấp |
| Chờ xác nhận kết quả | Kiểm hạng mục và xác nhận khi đủ / phản ánh hoặc tranh chấp | Hoàn thành bước của hộ nếu còn. Nếu đã làm hiển thị chờ khách | Kiểm giờ kết thúc, xác thực, trả đủ, kết quả và điều chỉnh. Hiện ai đã xác nhận, hạn phản hồi | Kết quả, xác minh hoặc quyết toán khi đủ |
| Đã hoàn thành | Đánh giá khi được phép / chứng từ | Xem quyền hưởng và tiến trình / trả lời đánh giá theo duyệt | Hoàn thành phục vụ không đồng nghĩa đã quyết toán hoặc chi tiền | Quyết toán, đánh giá |
| Chờ hủy | Xem tác động, rút nếu được cấp | Xác nhận hủy theo quyền / xem giao dịch | Hủy có thể còn mở; chỗ giữ theo quy tắc, đơn chưa xác nhận vẫn có hạn cũ. Thay đổi khi API xác nhận | Đơn và nghĩa vụ hoàn |
| Đã hủy/từ chối/hết hạn | Xem lý do, chọn lại hoặc xem khoản hoàn nếu có | Xem lịch sử và quyền phù hợp | Phân biệt 3 kết quả. Hiện mốc đóng và kết quả tiền riêng | Đơn, khoản hoàn, trạng thái |
| Chờ hoàn tiền | Xem giá trị đã quyết định và đã trả / chứng từ | Theo dõi hoặc ghi khoản đúng nguồn và quyền | Nghĩa vụ, lệnh và giao dịch là ba mốc. Khi có tranh chấp hiển thị tình trạng xử lý | Hoàn, xác minh, đối soát |
| Đã hoàn tiền | Xem chứng từ / hỗ trợ | Xem bản ghi và ảnh hưởng quyền hưởng theo vai | Chỉ dùng khoản giao dịch đã hoàn xác nhận. Khoản hoàn một phần có số còn lại riêng | Lệnh hoàn và sổ |
| Đề nghị đổi lịch | Gửi, hoặc xem phương án và xác nhận | Lập phương án hoặc phản hồi theo quyền | Lịch cũ vẫn hiện. Hạn phương án, chênh lệch và tình trạng trả chênh tách. Mất quyền cho xem lý do | Chi tiết đơn và căn cứ |
| Đề nghị bổ sung | Xem hạng mục, ảnh hưởng, đồng ý/trả chênh khi được cấp | Đề xuất hạng mục catalogue đang phục vụ khi đủ điều kiện | Show mốc áp dụng, chênh lệch và lịch cũ. Không thêm dòng đang chờ vào chỗ đã cam kết | Thông tin thanh toán, bổ sung |
| Tranh chấp | Xem trạng thái, cung cấp giải trình nếu được phép | Phản hồi theo quyền và theo dõi | Nêu đối tượng, mốc phản hồi, người xử lý và số tiền nếu quyền cho. Hành động xung đột ẩn hoặc báo lý do | Quyết định và căn cứ minh chứng |

### Thứ tự hiển thị khi nhiều trạng thái đồng thời

1. Tác vụ đang chặn đơn theo dữ liệu và quyền của vai, ví dụ tranh chấp hoặc đề nghị hủy mở. Hiện lý do và nơi theo dõi.
2. Việc thật sự của vai trên đơn và hạn gần nhất; nếu chờ đối tác chỉ ghi ai đang làm. Khoản tiền và lịch liên quan đi liền thẻ.
3. Tiến trình phục vụ và hạng mục theo bản cam kết hiện hành; đề xuất chưa chấp nhận có khung riêng.
4. Thanh toán của khách, khoản hoàn/đối soát, quyền hưởng và giải ngân ở các nhóm có nghĩa riêng. Hộ chỉ thấy thông tin trong phạm vi sở hữu, khách không xem sổ nội bộ.

**Đối chiếu cùng mã.** Dùng ID để định tuyến, mã tham chiếu để hiển thị. Dùng snapshot hạng mục được cam kết, thời điểm, số lượng, tiền và nguồn trên DTO. Đọc mới sau thao tác chính thức và khi nhận change feed. Khi phiên bản khác nhau, hiển thị trạng thái cần tải lại, không hiển thị hai giá trị như hai sự thật độc lập.

**Tiền.** “Khách đã trả”, “Hộ ghi thu trực tiếp”, “Quyền hưởng”, “Đủ điều kiện giải ngân” và “Đã giải ngân” là năm khái niệm riêng. Tổng hợp dùng report hiện hành, có nguồn và mốc. Voucher hiển thị giá/điều kiện theo bản báo giá đã được xác thực.

[Hợp đồng nguồn](14_TECHNICAL_IMPACT_AND_IMPLEMENTATION_PLAN.md) · [Bằng chứng liên vai](evidence/BASELINE.md)
