# Luồng tài chính và đồng bộ

Giai đoạn 07 bổ sung sổ chi phí nền tảng, voucher hai nguồn, hoàn do trách nhiệm nền tảng và nhánh hết hạn phần trả còn lại. Xem [sơ đồ dòng tiền, bảng trạng thái và công thức](15_STAGE_07.md) cùng [kịch bản thao tác ba vai](FINANCE_DEMO_GUIDE.md).

## Quyết toán và lệnh chi mô phỏng

Kết quả phục vụ, hủy, vắng mặt và phản ánh cung cấp căn cứ quyết toán theo phiên bản cam kết. Quyết toán chỉ tính phí trên dịch vụ được hưởng. Admin lập lệnh theo số dư khả dụng đã xác minh người nhận. Lệnh giữ nguồn trong cùng giao dịch, tạm khóa khi có tranh chấp và chỉ ghi đã chi sau đối soát Mock. Hoàn sau giải ngân tạo phiên bản điều chỉnh và phần phải thu riêng. [Sơ đồ quyết toán và trạng thái lệnh](14_STAGE_06.md#lệnh-chi-và-xử-lý-tranh-chấp).

## Đơn trực tuyến mô phỏng

```mermaid
flowchart LR
    A[Khách gửi yêu cầu] --> B[Giữ chỗ PENDING]
    B --> C[Hộ đồng ý, tạo intent trước]
    C --> D[Admin ghi tiền vào mô phỏng]
    D --> E{Đủ khoản trước đúng hạn?}
    E -->|Chưa đủ| C
    E -->|Đủ| F[CONFIRMED và phần còn lại]
    F --> G[Admin mô phỏng phần còn lại]
    G --> H[Chi tiết ba vai hiển thị đã đủ]
    C -->|Hết hạn| X[EXPIRED, trả chỗ]
    X -->|Tiền đến| Y[Chưa phân bổ, cần đối soát]
    F -->|Hủy được xác nhận| Z[CANCELLED, đối soát khoản đã áp]
```

- Mốc giữ chỗ được rút còn `min(hạn giữ ban đầu, giờ hộ đồng ý + 30 phút mặc định)`. Deadline balance dùng giờ sử dụng đầu tiên. Tiền thừa, khoản đến sau khi hủy/hết hạn và khoản đến khi có đề nghị hủy chưa xử lý được ghi chưa phân bổ. Transaction cũ không bị xóa. Trong demo, không có QR ngân hàng hoặc tự kích hoạt sau khi thanh toán trễ.
- Mốc hoàn thành ở luật hiện hành do hộ chọn sau giờ dự kiến kết thúc. Demo thêm điều kiện trả đủ trước khi gọi hoàn thành. Chưa có check-in, xác nhận hai chiều, quyết toán, chi hoặc đối soát ngân hàng. Do đó bước tiền ra không nối vào sơ đồ triển khai.
- Nguồn và hàm tại [hold/transition/simulatePayment](../../backend/src/bookings/service.js), [openDemoAdvance/applyDemoTransfer](../../backend/src/bookings/demo-payment.js) và [màn chi tiết Flutter](../../frontend/mobile-app/tourism_ui/lib/src/live/bookings.dart).

### Đối chiếu thực tế đơn DC-000001

| Bước | Flutter khách | Flutter hộ | React Admin | Database/API |
|---|---|---|---|---|
| Giữ chỗ | Đơn thử được tạo qua API | Đơn cần xử lý trong Web hộ | Có thể tìm theo mã | `PENDING`, tổng 400.000, chưa có tiền |
| Hộ đồng ý | Chi tiết có khoản trước/chờ trả | Đã bấm Đồng ý phục vụ trên trình duyệt ở lần xác minh trước | Intent trước hiện trong modal | `PENDING`, intent 120.000, vẫn giữ chỗ |
| Chuyển thiếu, sau đó đủ | Khi đọc lại thấy chuyển trạng thái | Khi mở đơn thấy cùng trạng thái | Đã nhập 50.000 rồi 70.000 ở lần xác minh trước | Ba role đọc `CONFIRMED`; khoản trước 120.000, balance 280.000 |
| Trả hết | Chuyến đi → Sắp tới → đơn, số áp 400.000 | Đơn đặt → cùng đơn, số áp 400.000 | Đã ghi thêm 280.000 ở lần trước; lần này xem đủ ba dòng | Ba bản chiếu cùng 400.000 đã áp, 0 còn, 0 chưa áp, 0 dòng sổ hộ |
| Xác thực/phục vụ/hoàn thành → quyết toán/chi | Chưa chạy phần xác thực và chuyển tiền | Đơn đối chiếu mới ở CONFIRMED, chưa đến thời điểm phục vụ | Chưa có màn quyết toán/chi | Không có kết quả E2E từ check-in đến đối soát ngân hàng |

[Ảnh khách](evidence/guest-payment.png) · [Ảnh hộ](evidence/host-payment.png) · [Ảnh Admin](evidence/admin-payment.png) · [Payload đã lọc](evidence/booking-projections.json) · [Dòng dữ liệu](evidence/database-review.json). Việc mở đồng thời ba màn và so sánh payload chứng minh nhất quán sau khi tải dữ liệu. Nó không chứng minh thời gian nhận thông báo realtime cho mọi chuyển tiếp. Phần kiểm thử có ca transaction/rollback độc lập.

## Hủy, hoàn và chi phí hộ

1. Khách mở yêu cầu hủy trước giờ sử dụng. Row `schedule_requests` lưu `BOOKING_CANCEL` và set tham chiếu. API hiện `CANCEL_REQUESTED`. Hộ xác nhận thì booking `CANCELLED` và trả chỗ. Khách rút yêu cầu khi còn trong hạn cho phép. Booking chưa xác nhận vẫn hết hạn theo hạn giữ.
2. Với đơn thường, hộ ghi `REFUND_AGREEMENT`, điều chỉnh `REFUND_ADJUSTMENT`, ghi `REFUND` và có thể đảo giao dịch đủ điều kiện. Mỗi thao tác kiểm token, quyền, hạn mức và audit. Nếp không tự tính tiền theo mốc hủy và không kiểm động tác chuyển khoản ngoài app. Ở đơn demo, sổ thủ công bị chặn, khoản demo đã thu vào đơn hủy chuyển sang cần đối soát, chưa có hoàn mô phỏng tiếp.
3. Hộ có màn Báo cáo và chi phí. Tạo chi phí lẻ và void theo ID. Thực thu/đã hoàn lấy theo ngày chứng từ sổ hộ, giá trị đơn theo ngày tạo, giá trị hoàn thành theo lúc đóng, khoản phải hoàn là công thức trên toàn bộ sổ của hộ.

[Hủy booking](../../backend/src/bookings/cancellation-service.js) · [Sổ/giới hạn dòng hoàn](../../backend/src/bookings/service.js) · [Báo cáo và chi phí](../../backend/src/households/workspace.js). IT booking đã chạy các thao tác và điều kiện hủy/hoàn, không chạy chuyển tiền thật.

## Trao đổi, đổi lịch và phản ánh

| Luồng | Tình huống kiểm được | Điểm dừng hiện tại |
|---|---|---|
| Đổi lịch | Khách gửi yêu cầu theo đơn thường → hộ lập báo giá/phương án → khách chấp thuận → set cũ được lưu, set mới thành hiện hành. IT kiểm suy ra khoản giá mới, hết hạn phương án và quyền. | Từ chối với đơn demo để số tiền không lệch so với intent. Không tạo lệnh chênh lệch tài chính. |
| Phản ánh/tranh chấp | Flutter gửi văn bản liên quan hộ/đơn → React Admin đọc và xử lý → khách nhận cập nhật; test phần phản ánh. | Không có khóa tiền hoặc căn cứ xử lý lệnh chi. |
| Hoàn sau giải ngân | Không thể mở luồng kiểm vì chưa có lệnh chi. | Cần quyết toán, theo vết lệnh hoàn và thu hồi công nợ. |
| Đóng phí/gia hạn | Chưa có invoice, kỳ, ngày hiệu lực hoặc thanh toán phí. | Quyền hộ vẫn theo phê duyệt hồ sơ hiện hành, không có kỳ phí để kiểm. |

[API phản ánh và đề nghị](../../backend/src/customers/requests.js) · [Đổi lịch và lưu set](../../backend/src/customers/proposals.js). Các ca này dùng hồ sơ kiểm thử riêng. Không gộp kết quả hủy/đổi lịch cũ vào cùng một giao dịch demo đã thu tiền.

### Luồng cũ chạy riêng ở 5019

Schema kiểm thử 5019 sinh mã `DC-000001` cho **một đơn khác**, nguồn `CUSTOM_PROPOSAL`, không có policy thanh toán demo. Khách chấp thuận phương án phòng, sau đó dời ngày nhận phòng từ **19/12 sang 20/12** theo đề xuất hộ. Booking giữ nguyên ID, hạng mục chuyển từ ID 1 sang ID 2. Sau khi hộ ghi cọc 120.000 đ, khách yêu cầu hủy, hộ xác nhận và ghi thỏa thuận hoàn cùng dòng thực hoàn thủ công 120.000 đ. Khách gửi phản ánh theo đơn và Admin xử lý đến RESOLVED.

| Nơi đối chiếu | Dữ liệu quan sát được |
|---|---|
| Flutter khách | Đã hủy, lịch mới, xem khoản thu và hoàn do hộ ghi. [Ảnh](evidence/legacy-guest-payment.png) |
| Flutter hộ | Đã hủy, cùng khoản thu/hoàn và lịch sử. [Ảnh](evidence/legacy-host-payment.png) |
| React Admin | Đọc ba dòng trong chi tiết đơn hoặc sổ. Phản ánh đã xử lý. [Ảnh chi tiết](evidence/legacy-admin-payment.png) · [Phản ánh](evidence/legacy-admin-complaints.png) |
| API ba vai | CANCELLED, thu 120.000 đ, thực hoàn ghi 120.000 đ, còn hoàn 0 đ. [Payload](evidence/legacy-workflows.json) |
| Database 5019 | Hai set cũ/mới RELEASED, ba loại dòng `RECEIPT`, `REFUND_AGREEMENT`, `REFUND`, phản ánh RESOLVED. [Đối chiếu](evidence/database-review.json) |

Ảnh được chụp trên các bản UI hiện hành với proxy kiểm thử nội bộ trỏ API đến schema 5019. Khoản thực hoàn ở đây là ghi sổ thử nghiệm; kịch bản không gọi ngân hàng.

## Đồng bộ và giới hạn

`notifyBooking` phát chủ đề `bookings`, `exchanges`, `notifications` cho đúng chủ thể. Flutter và React theo [change feed](../../backend/src/shared/realtime.js) rồi đọc lại REST. Data trạng thái hiệu lực gồm booking, yêu cầu hủy và tiền riêng. Admin có thể tải lại, client đọc sau khi giao dịch commit. Số tiền sổ hộ và tiền demo có biểu diễn riêng, nên báo cáo thu hộ không tự cộng tiền demo.

Sau khi hộ đồng ý, nhãn chi tiết demo nói “Chờ thanh toán trước”, còn danh sách và các thẻ “Việc cần làm” có thể vẫn nói “Chờ hộ xác nhận” vì dựa vào `booking.status = PENDING` và danh sách không trả intent. Tách trạng thái phục vụ và thanh toán vẫn cần thêm DTO thích hợp cho danh sách, bộ lọc và thông báo.
## Luồng tài chính và phục vụ Giai đoạn 04–05

```mermaid
flowchart TD
  A[Đơn xác nhận và đủ thanh toán] --> B[Khách cung cấp mã đến]
  B --> C[Hộ ghi kết quả từng hạng mục]
  C --> D[Chờ khách và hộ xác nhận]
  D --> E[Hai bên xác nhận]
  D --> F[Quá hạn hoặc căn cứ thiếu]
  E --> G[Hoàn thành và chờ quyết toán]
  F --> H[Áp điều kiện kiểm tra 72 giờ hoặc 5 ngày]
  C --> I[Phản ánh theo đơn hoặc hạng mục]
  I --> J[Tạm giữ khoản khả dụng theo phạm vi]
  J --> K[Admin ghi căn cứ hoàn hoặc mở khóa]
```

Điều chỉnh có phương án giữ chỗ độc lập. Khoản tăng đủ tiền mới đổi cam kết, khoản giảm chỉ tạo nghĩa vụ hoàn. Hủy căn cứ thời điểm yêu cầu, áp từng ngưỡng của snapshot. [Chi tiết và trường hợp ngoại lệ](13_STAGE_04_05.md).
