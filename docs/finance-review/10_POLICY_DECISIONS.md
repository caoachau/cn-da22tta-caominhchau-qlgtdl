# Quyết định, khác biệt và nội dung cần chủ dự án chốt

## Chính sách áp dụng trong thử nghiệm Giai đoạn 07

- Báo giá không dành voucher. Giữ đơn mới dành lượt và vốn theo bên tài trợ. Khi nhánh hủy hợp lệ chưa sử dụng dịch vụ, trả ngân sách chưa ghi nhận và hoàn tối đa phần tiền khách thực trả.
- Đơn chưa bắt đầu mà không trả đủ phần còn lại đúng hạn được đóng và ghi khoản phải hoàn phần khách đã trả. Tiền lỗi do nền tảng được tách nguồn và nghĩa vụ khỏi quyền lợi hộ.
- Hạn chi Mock làm việc theo ngày giờ Việt Nam, bỏ thứ Bảy và Chủ nhật. Chi phí nội bộ có lịch sử ghi nhận và quyết định riêng, tách khỏi phát lệnh chuyển tiền.

[Chi tiết công thức và các giới hạn](15_STAGE_07.md) · [Điều kiện vận hành](FINANCE_PRODUCTION_GAPS.md)

## Chính sách thí điểm Giai đoạn 06

- Lấy tỷ lệ phí từ bản chốt của đơn, làm tròn phí một lần trên tổng giá trị dịch vụ đủ điều kiện. Bồi hoàn hủy hoặc No-show có phí giao dịch bằng 0.
- Hạn dự kiến là 2 ngày làm việc cho giải ngân và 3 ngày làm việc cho hoàn, theo giờ Việt Nam và lịch cuối tuần. Ngày lễ và lịch tự lập lệnh cần cấu hình riêng.
- Lệnh tiền ra Mock chỉ ghi hoàn tất sau khi đối chiếu kết quả, số tiền, tham chiếu duy nhất và tài khoản đã chốt. Khi kết quả chưa rõ, số tiền vẫn được dành cho lệnh.
- Dự phòng dùng số dư đã có trong sổ vốn Mock riêng. Thu hồi hoàn ứng trước, rồi cấp phần còn lại cho nghĩa vụ của đơn. Bù trừ theo đồng ý của hộ, đúng đơn có khoản được hưởng và hạn mức.

[Kết quả và giới hạn Giai đoạn 06](14_STAGE_06.md).

## Các quyết định trước Giai đoạn 06

| Quyết định hoặc khác biệt đã ghi nhận | Lý do và ảnh hưởng | Kiến nghị trước khi phát triển tiếp |
|---|---|---|
| Giữ `mysql2` và SQL migration. Không thêm Prisma. | Repo hiện tại dùng khóa và transaction tại các repository, migration SQL được kiểm cấu trúc. Đặc tả ghi Prisma, nên mục công nghệ bị đánh dấu ISSUE. | Chốt cập nhật đặc tả theo repo hiện tại hoặc lập dự án chuyển ORM riêng có hồi quy. |
| Chỉ triển khai tiền vào demo qua Admin, dùng mã NEP ngẫu nhiên và hai bảng payment. | Chưa có cấu hình SePay. Chứng minh logic tiền vào, vai trò và khử trùng mà không gọi ngân hàng. Còn thiếu giao dịch thật, QR, webhook và các mục đích khác. | Chốt Sandbox/kiểu webhook và mã nhận diện, tài khoản nhận, URL callback, luồng recovery và kiểm đối soát. Cấu hình bí mật ngoài báo cáo. |
| 30% và 30 phút cấu hình mặc định, áp cho mọi booking trực tuyến demo có giá >0. | Khớp giá trị minh họa phổ biến. Chưa chọn 50% cho chuẩn bị đặc biệt, tỷ lệ gói, 100% sản phẩm. Điểm làm tròn của demo là làm tròn lên. | Chốt cách xác định tỷ lệ theo item/gói, làm tròn, 0đ/voucher, mức tối đa và version. |
| Cắt hold theo hạn ký quỹ và thu balance trước `first_starts_at`. | Agenda và khả dụng tái sử dụng hold hiện hữu. Không có mốc thanh toán balance khác, thời gian gia hạn riêng hoặc cho trả sau. | Chốt hạn balance, nhắc/điều kiện phục vụ và xử lý đã trả trước nhưng thiếu balance. |
| Một intent mỗi purpose; trả thừa vào chưa phân bổ; tới muộn và sau hủy không phục hồi đơn. | Bảo toàn sự kiện demo. Chưa có khoản giữ riêng và quy trình hoàn/đối soát. Khi đang đề nghị hủy, receipt demo mới được ghi chưa áp. | Chốt hành vi khi rút yêu cầu hủy, nhận nhiều giao dịch, gán sai mã hoặc muốn nhận lại đơn. |
| Trạng thái DB booking vẫn PENDING cho tới đủ khoản trước, thêm DTO payment chi tiết. | Giảm thay đổi schema và dùng chung giữ chỗ. List, filter và tác vụ hộ chưa biết trạng thái thanh toán độc lập. | Chốt trạng thái thanh toán hiển thị, lọc, thông báo và chuyển quyền giữa UI. |
| Đơn offline/phương án riêng/đơn cũ vẫn theo luồng trước; chặn đổi lịch và ghi sổ tay cho đơn demo. | Ngăn nhập chung hai nguồn và ngăn giá thay đổi vượt cấu trúc intent chưa có điều chỉnh. Quyết định này giới hạn demo so với đặc tả. | Thống nhất kênh đặt cần thanh toán nền tảng; xây nghiệp vụ chênh lệch và migration dữ liệu có kiểm chứng nguồn. |
| Hoàn thành một phía vẫn tồn tại; bản demo thêm điều kiện đã đủ tiền. | Tái sử dụng luồng booking cũ. Không có xác nhận hai chiều, check-in và 72h/5 ngày dù có định hướng đặc tả. | Chốt người xác nhận, từng kết quả phục vụ, ngưỡng bằng chứng, trường hợp không có mạng và xử lý ngoại lệ. |
| Mức phí 100.000 đ/tháng và 3% được dùng làm số kỳ vọng trong báo cáo. | Chưa có phí nền tảng để cho chạy. Không xem giá trị minh họa là chính sách đã áp dụng. | Xác nhận biểu phí, thời hạn, gia hạn sớm/muộn, miễn/giảm, kỳ hồi tố, bảo lưu quyền của hộ cũ. |
| Chưa có công thức hủy thanh toán hoặc lệnh chi trong bản mô phỏng. | Giữ quy trình hủy đang dùng và ghi thu–hoàn thủ công. Số tiền khách có quyền nhận lại chưa tự tính theo Master. | Chốt mốc ≥72h, [24h,72h), <24h; thời điểm tính khi khách gửi; ngoại lệ, voucher, phí ngân hàng và phần giữ của hộ. |
| Chưa xây các giai đoạn 2/3 và nhiều nghiệp vụ cốt lõi giai đoạn 1. | Đã bàn giao lát cắt tiền vào trước. Khoảng trống gồm hợp tác, hoàn thành, settlement, payout, tranh chấp, đối soát, công nợ. | Ưu tiên sổ nghĩa vụ và luồng tiền ra sau khi thống nhất rule. Dùng trạng thái và nguồn tiền tách riêng. |
| Migration 008 chỉ có trên DB test/preview trong xác minh. | Hành vi chạy cổng chính chưa dựa bảng mới. Read-only xác nhận pending. | Khi release có phê duyệt, lập kế hoạch migration, backup, đối chiếu version và feature flag. |

Những quyết định cần ưu tiên là mô hình nhận và chi tiền, trách nhiệm phê duyệt, nguồn hoàn, chính sách hủy–bồi hoàn, chứng cứ đủ để quyết toán và phạm vi hộ chịu phí. Các điều kiện cung cấp dịch vụ và trách nhiệm vận hành tiền thật cần được chủ dự án đối chiếu với đối tác được chọn trước rollout. Đây là danh sách quyết định triển khai, không phải kết luận pháp lý.
## Chính sách thí điểm Giai đoạn 04–05

- Chốt bản chính sách theo đơn. Tỷ lệ bảo đảm mặc định 30%, dịch vụ đặc biệt 50%. API quản trị có thể chọn từng dịch vụ hoặc nhóm dịch vụ cho chính sách có hiệu lực trong tương lai. Nếu cùng hạng mục khớp cả hai danh sách, áp mức đặc biệt một lần. Mốc bồi hoàn hủy 72 và 24 giờ, tỷ lệ bảo đảm được tính riêng với số thực trả.
- Mặc định 24 giờ để hộ phản hồi yêu cầu hủy hợp lệ của đơn đã xác nhận, giới hạn đến giờ bắt đầu phục vụ. Quyết định dựa vào giờ khách gửi yêu cầu. Hủy, No-show và tranh chấp chỉ ghi nghĩa vụ tài chính.
- Xác thực bằng mã 8 số do khách chủ động lấy. Sau 72 giờ chỉ tự hoàn thành nếu người xác nhận là khách, đã xác thực bằng mã và tất cả hạng mục có kết quả đầy đủ. Nhánh thiếu căn cứ đưa Admin xử lý.
- Giữ thời hạn hợp đồng và quyền sử dụng đã thanh toán độc lập. Mốc chuyển tiếp thử nghiệm áp cho hộ mở sau `NEP_COOPERATION_ENFORCE_FROM`; hộ tạo trước mốc và chưa tham gia giữ khả năng nhận đơn trong cấu hình test. Việc áp mốc chính thức cần dữ liệu và quyết định triển khai riêng.

[Phạm vi và các quyết định còn mở](13_STAGE_04_05.md).
