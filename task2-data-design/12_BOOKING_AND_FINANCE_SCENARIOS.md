# 60 đơn thử và điểm kiểm tài chính Mock

| Nhánh | Số đơn | Checkpoint | Thiết lập bằng API |
| --- | --- | --- | --- |
| HOLD_PENDING | 5 | PENDING; reservation HELD | Khách lấy quote và gửi, giữ tại thời điểm demo. Sau lượt kiểm mới tiến trạng thái. |
| AWAIT_PAYMENT | 4 | Chờ thanh toán Mock theo hợp đồng | Hộ chấp thuận theo luồng phí hiện có. Giữ intent đang chờ, đối chiếu nguồn DEMO. |
| CONFIRMED | 6 | CONFIRMED; lịch đã cam kết | Hộ xác nhận và ghi đủ số Mock cần thiết từ intent. Bỏ qua giao dịch khi luồng cấu hình không yêu cầu. |
| IN_SERVICE | 3 | Đang phục vụ | Đơn đã đủ điều kiện và tới giờ, khách lấy mã, hộ check-in. |
| PARTIAL | 3 | Kết quả một phần; chờ xác nhận hoặc rà soát | Đơn nhiều dòng hoặc số người thực dùng thấp hơn. Ghi outcome có lý do, phần chưa dùng và bằng chứng theo quyền. |
| COMPLETED_REVIEW | 6 | COMPLETED; một hàng review phù hợp quyền | Hoàn tất outcome, hộ báo hoàn thành, khách xác nhận và gửi đánh giá; Admin duyệt theo biến thể. |
| DATE_CHANGE | 3 | Gửi phương án, chờ chênh hoặc nhập lịch mới | Tạo request khi còn quyền, quote phương án, giữ lịch mới; khách từ chối/chấp nhận và bổ sung Mock nếu áp dụng. |
| SUPPLEMENT | 3 | Phụ phí khi đang phục vụ; theo biến thể ghi nhận hoặc giải phóng | Sau check-in, hộ đề nghị thêm service đã công bố và còn chỗ; khách đồng ý/từ chối, Mock thanh toán nếu có. |
| CANCEL_REQUEST | 4 | CANCEL_REQUESTED ở giao diện; chỗ giữ theo chính sách | Khách gửi yêu cầu hủy đơn CONFIRMED, hộ xem và chưa chốt ở checkpoint. |
| CANCELLED | 3 | CANCELLED | Yêu cầu hủy rồi hộ xác nhận, đối chiếu release và quyền xem lịch sử. |
| REFUND_MOCK | 4 | Có nghĩa vụ hoàn hoặc hoàn đã chi theo checkpoint | Hủy/điều chỉnh/tranh chấp tạo căn cứ. Admin đối chiếu, xác minh tài khoản thử và vận hành lệnh Mock. |
| DISPUTE | 3 | Đang tranh chấp hoặc đã có quyết định | Khách phản ánh từ đơn hợp lệ; hộ đáp; Admin xử lý theo hồ sơ và bằng chứng. |
| PAYOUT_MOCK | 3 | Đủ điều kiện, chờ chi hoặc chi Mock | Hoàn thành, qua điều kiện theo policy, quyết toán và thao tác lệnh Mock. |
| OFFLINE | 6 | Đơn trực tiếp, thu/chi trực tiếp theo trường hợp | Hộ ghi đơn từ lịch còn chỗ, phương thức ngoài Nếp., chứng từ theo kịch bản, không ra receipt platform. |
| REJECT_OR_EXPIRE | 4 | REJECTED hoặc EXPIRED | Hộ từ chối có lý do hoặc để hết hạn giữ chỗ theo policy; kiểm chỗ khả dụng lại. |

54 đơn ONLINE, 6 OFFLINE. Mã BKD là khóa kịch bản, không thay mã đơn hiển thị do Backend sinh. JSON chứa hạng mục phòng với khoảng đêm, dịch vụ với service/slot/offer, SKU món theo offer, quan hệ hộ và khách. Hai hộ trong giỏ sinh từng đơn đúng hộ. Giới hạn giữ đang dùng ở mốc chốt là tối đa 24 giờ, trước 2 giờ, tối thiểu 30 phút phản hồi, số đề nghị đồng thời theo guard kiểm thực tế. Chủ dự án duyệt kịch bản trước khi setup.

- **Đổi lịch** quote và kiểm reservation set cũ/mới, trạng thái chờ xác nhận/phần chênh. Chỉ áp set mới khi API đủ điều kiện.
- **Bổ sung khi phục vụ** hộ đã check-in, tạo đề nghị IN_SERVICE_SUPPLEMENT chỉ với item SERVICE và open slot hợp lệ. Khách đồng ý hoặc từ chối. Mock khoản bổ sung theo intent, không áp lại voucher cũ. Giữ kết quả đã ghi.
- **Hoàn tiền** phát sinh nghĩa vụ từ hành động và điều kiện được hỗ trợ. Tạo hồ sơ người nhận thử, Admin xác minh, lập lệnh rồi thực hiện Mock khi đạt trạng thái hợp lệ. So tiền đã nhận/thực hoàn và idempotency.
- **Tranh chấp và giải ngân** đi qua hồ sơ có chứng cứ hợp lệ. Khi đủ thời gian/căn cứ, chạy quyết toán rồi lệnh Mock, hoặc giữ trạng thái chờ nếu chưa đủ. Ledger, chính sách, phí và điều kiện giải ngân lấy từ mốc nghiệm thu. Không đưa số tiền ròng mẫu vào payload.
- **Đơn trực tiếp** kênh PHONE/WALK_IN/OTHER nhận từ manifest theo kịch bản, OTHER có nội dung đã thỏa thuận. API quote/ghi đơn, sổ thu hoàn trực tiếp. Hiển thị riêng khỏi tiền qua Nếp.

Kịch bản theo checkpoint độc lập cho trạng thái phụ thuộc thời gian. Cần cân đối clock logic, giờ thật của MySQL và event hết hạn khi dựng. Số đơn là 60 định danh, không cộng đổi lịch/bổ sung như đơn mới. [CSV 60 đơn](data/booking-scenarios.csv) · [Kịch bản review](data/review-scenarios.csv).
