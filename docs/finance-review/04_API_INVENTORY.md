# Danh mục API và cơ chế backend

## Giai đoạn 07 · Báo cáo, chứng từ và quản trị Mock

Mọi đường dẫn dưới đây có tiền tố `/api/v1`. API kiểm quyền Admin hoặc chủ thể của đơn tương ứng. Có tài liệu OpenAPI tại `/api/openapi.json` của máy chủ thử.

| Quyền | API | Mục đích |
|---|---|---|
| Admin | `GET /admin/finance/report` và `/admin/finance/report.csv` | `from`, `to`, `source`, `householdId`, `locality`, `itemType`, `status`. Tổng hợp theo kỳ và số dư tại thời điểm lấy báo cáo. |
| Admin | `GET`, `POST /admin/finance/platform-expenses` | Danh sách theo kỳ hoặc ghi khoản chi có căn cứ và mã chống trùng. |
| Admin | `GET /admin/finance/platform-expenses/{id}`, `POST /admin/finance/platform-expenses/{id}/events` | Xem chi tiết, xác nhận đã chi hoặc hủy khoản chưa thanh toán. |
| Admin | `GET`, `POST /admin/finance/fulfillment-policies` | Phiên bản hiện hành, lịch sử và chính sách mới có hiệu lực tương lai. |
| Admin | `POST /admin/finance/outbound-orders/{orderId}/verify` | Ghi biên bản hoặc xác nhận chưa chuyển qua kho Mock bất biến. |
| Admin và hộ | `GET`, `POST /admin/finance/vouchers` hoặc `/households/me/finance/vouchers` | Tạo và xem chương trình theo quyền của bên tài trợ. |
| Khách, hộ, Admin | `GET /bookings/{bookingId}/finance-statement`, thêm `.csv` khi tải. Hộ thêm `/households/me` và Admin thêm `/admin` trước `/bookings`. | Các khoản hiện có của đơn và CSV theo quyền người xem. |
| Khách | `POST /bookings/quote`, `POST /bookings` | Trường `voucherCode` tùy chọn. Giá cuối, hạn mức và nguồn bảo trợ được xác định phía server. |
| Hộ | `POST /households/me/bookings/{id}/change-requests` | Mở đề xuất từ chi tiết đơn đã thanh toán đủ, trước phục vụ. Khách nhận thông báo khi hộ gửi phương án đã báo giá. Giữ cam kết cũ cho tới khi chấp thuận và thanh toán đủ. |

[Mô tả endpoints và schema OpenAPI](../../backend/src/bookings/openapi.js) · [Router](../../backend/src/finance/router.js)

## Giai đoạn 06 · Tiền ra Mock

Các đường dẫn dưới đây dùng tiền tố `/api/v1` và yêu cầu môi trường Mock đã bật. [Công thức, ERD và kịch bản](14_STAGE_06.md) · [Swagger](../../backend/src/bookings/openapi.js).

| Vai | API | Hành động |
|---|---|---|
| Admin | `GET /admin/finance/settlements`, `POST /admin/bookings/{bookingId}/settlement` | Xem đơn chờ chốt và tạo một phiên bản quyết toán. |
| Admin | `GET /admin/finance/outbound-balances/{kind}` | Lọc `payout`, `refund` hoặc `debt` theo hộ và trang con trỏ. |
| Admin | `GET`, `POST /admin/finance/outbound-orders` | Danh sách và lập lệnh từ số tiền hợp lệ còn khả dụng. |
| Admin | `GET /admin/finance/outbound-orders/{orderId}` | Số tiền, dòng lệnh, mã tham chiếu và lịch sử xử lý. |
| Admin | `POST /admin/finance/outbound-orders/{orderId}/{action}` | `start`, `record`, `reconcile`, `cancel`, `unknown` theo quyền và trạng thái. |
| Khách | `PUT /bookings/{bookingId}/refund-recipient` | Khai tài khoản nhận hoàn. Chi tiết đơn trả trạng thái và phần số cuối. |
| Admin | `GET /admin/bookings/{bookingId}/refund-recipient`, `POST …/refund-recipient/verify` | Xem thông tin nhận và xác minh phiên bản. |
| Hộ | `GET /households/me/finance/outbound` | Chờ phục vụ, chờ quyết toán, đã dành, đã chi Mock, phí, công nợ và bảng kê. |
| Hộ | `POST /households/me/bookings/{bookingId}/debt/payment-claim`, `POST …/debt/offset-consent` | Lấy mã hoàn trả hoặc đồng ý bù theo đơn và hạn mức. |
| Admin | `POST /admin/finance/demo-debt-repayments/{intentId}` | Đối chiếu tiền vào Mock theo mã trả công nợ. |
| Admin | `POST /admin/bookings/{bookingId}/debt/offset`, `POST …/debt/fund-refund` | Bù trừ khi đã chấp thuận hoặc ứng từ nguồn dự phòng sẵn có. |

## Danh mục giai đoạn trước

Các bảng đầu ghi nhận kỳ rà soát gốc 11/12/2026. Các API thanh toán và hợp tác mới xem tại [Giai đoạn 02–03](12_STAGE_02_03.md). API xác thực và điều chỉnh nằm ở phần cập nhật dưới đây.

Đường dẫn dưới đây tương đối với API v1. Bảng được trích từ [OpenAPI](../../backend/src/openapi.js), đối chiếu với [booking router](../../backend/src/bookings/router.js), [yêu cầu và phản ánh](../../backend/src/customers/requests.js) và [workspace hộ](../../backend/src/households/workspace.js). Nhóm review và thông báo được giữ vì nối với hoàn thành/dòng tiền. Log kiểm thử theo họ luồng, không khẳng định mỗi biến thể request đều đã chạy.

| Method | Endpoint | Chức năng | Vai trò | Tích hợp | Kiểm thử |
|---|---|---|---|---|---|
| GET | `/households/me/places/{placeId}/booking-commitments` | Xem các đơn còn cam kết của nội dung thuộc hộ | Hộ (đúng chủ) | Flutter hộ | IT content theo tài nguyên; kiểm tra không phải thu tiền |
| GET | `/households/me/rooms/{roomId}/booking-commitments` | Xem các đơn còn cam kết của nội dung thuộc hộ | Hộ (đúng chủ) | Flutter hộ | IT content theo tài nguyên; kiểm tra không phải thu tiền |
| GET | `/households/me/services/{serviceId}/booking-commitments` | Xem các đơn còn cam kết của nội dung thuộc hộ | Hộ (đúng chủ) | Flutter hộ | IT content theo tài nguyên; kiểm tra không phải thu tiền |
| GET | `/households/me/products/{resourceId}/booking-commitments` | Xem các đơn còn cam kết của nội dung thuộc hộ | Hộ (đúng chủ) | Flutter hộ | IT content theo tài nguyên; kiểm tra không phải thu tiền |
| GET | `/public/services/{serviceId}/slots` | Khung giờ đang mở và sức chứa còn lại; thông tin tham khảo, không giữ chỗ | Công khai | Flutter khách | IT booking/calendar |
| GET | `/public/rooms/{roomId}/availability` | Kiểm tra phòng theo ngày nhận/trả tại giờ Việt Nam; không giữ chỗ | Công khai | Flutter khách | IT booking/calendar |
| POST | `/bookings/quote` | Báo giá và kiểm tra toàn bộ giỏ; không giữ chỗ | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng IT bookings; không suy ra mọi biến thể |
| GET | `/bookings` | Booking khách đã đặt, bao gồm khách có vai trò HOUSEHOLD | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng IT bookings; không suy ra mọi biến thể |
| POST | `/bookings` | Giữ chỗ tối đa 24 giờ, kết thúc trước sử dụng 2 giờ, cần ít nhất 30 phút phản hồi; chấp nhận báo giá và khóa chống trùng; idempotencyKey cố định khi thử lại | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng IT bookings; không suy ra mọi biến thể |
| GET | `/bookings/{bookingId}` | Booking, các hạng mục, điều kiện chốt, lịch sử, sổ tiền và review | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng IT bookings; không suy ra mọi biến thể |
| GET | `/households/me/bookings` | Danh sách booking theo quyền; quản trị chỉ đọc | Hộ (đúng chủ) | Flutter hộ | Họ luồng IT bookings; không suy ra mọi biến thể |
| GET | `/households/me/bookings/{bookingId}` | Booking, các hạng mục, điều kiện chốt, lịch sử, sổ tiền và review | Hộ (đúng chủ) | Flutter hộ | Họ luồng IT bookings; không suy ra mọi biến thể |
| GET | `/admin/bookings` | Danh sách booking theo quyền; quản trị chỉ đọc | Admin | React Admin | Họ luồng IT bookings; không suy ra mọi biến thể |
| GET | `/admin/bookings/{bookingId}` | Booking, các hạng mục, điều kiện chốt, lịch sử, sổ tiền và review | Admin | React Admin | Họ luồng IT bookings; không suy ra mọi biến thể |
| POST | `/households/me/bookings/offline/quote` | Chủ hộ kiểm tra sức chứa và giá đang áp dụng; chưa giữ chỗ | Hộ (đúng chủ) | Flutter hộ | Họ luồng IT bookings; không suy ra mọi biến thể |
| POST | `/households/me/bookings/offline` | Chủ hộ ghi đơn khách đã đồng ý; xác nhận và trừ chỗ ngay, cùng hạn mức với khách đặt trên app | Hộ (đúng chủ) | Flutter hộ | Họ luồng IT bookings; không suy ra mọi biến thể |
| POST | `/households/me/bookings/{bookingId}/confirm` | confirm: kiểm tra trạng thái, quyền, thời điểm và expectedToken | Hộ (đúng chủ) | Flutter hộ | Họ luồng IT bookings; không suy ra mọi biến thể |
| POST | `/households/me/bookings/{bookingId}/reject` | reject: kiểm tra trạng thái, quyền, thời điểm và expectedToken | Hộ (đúng chủ) | Flutter hộ | Họ luồng IT bookings; không suy ra mọi biến thể |
| POST | `/bookings/{bookingId}/cancel` | Legacy: khách nhận CANCELLATION_REQUEST_REQUIRED; dùng cancellation-requests | Khách hoặc HOUSEHOLD dùng vai khách | Endpoint tương thích, Flutter dùng yêu cầu hủy | IT bookings kiểm trả lỗi theo chính sách mới |
| POST | `/households/me/bookings/{bookingId}/complete` | complete: kiểm tra trạng thái, quyền, thời điểm và expectedToken | Hộ (đúng chủ) | Flutter hộ | Họ luồng IT bookings; không suy ra mọi biến thể |
| POST | `/households/me/bookings/{bookingId}/cancel` | Hộ chủ động hủy trước giờ sử dụng, khi chưa có yêu cầu hủy đang mở | Hộ (đúng chủ) | Flutter hộ | Họ luồng IT bookings; không suy ra mọi biến thể |
| POST | `/bookings/{bookingId}/cancellation-requests` | Gửi yêu cầu hủy; giữ cam kết cho đến khi hộ xác nhận. Không kéo dài hạn đơn PENDING. | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng IT bookings; không suy ra mọi biến thể |
| POST | `/bookings/{bookingId}/cancellation-requests/{requestId}/withdraw` | Rút yêu cầu hoặc hộ xác nhận hủy; idempotent, kiểm token và cam kết gốc | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng IT bookings; không suy ra mọi biến thể |
| POST | `/households/me/bookings/{bookingId}/cancellation-requests/{requestId}/confirm` | Rút yêu cầu hoặc hộ xác nhận hủy; idempotent, kiểm token và cam kết gốc | Hộ (đúng chủ) | Flutter hộ | Họ luồng IT bookings; không suy ra mọi biến thể |
| GET | `/notifications` | Thông báo riêng của tài khoản hiện tại | Người có phiên, theo tài khoản | Hai Flutter | Họ luồng IT bookings; không suy ra mọi biến thể |
| POST | `/notifications/read-all` | Đánh dấu tất cả thông báo của tài khoản hiện tại đã đọc | Người có phiên, theo tài khoản | Hai Flutter | Họ luồng IT bookings; không suy ra mọi biến thể |
| POST | `/notifications/{notificationId}/read` | Đánh dấu thông báo của chính tài khoản là đã đọc | Người có phiên, theo tài khoản | Hai Flutter | Họ luồng IT bookings; không suy ra mọi biến thể |
| POST | `/households/me/bookings/{bookingId}/financial-entries` | Ghi thu tiền, thỏa thuận hoàn (không phải thực chi) hoặc thực hoàn; chỉ chủ hộ | Hộ (đúng chủ) | Flutter hộ | Họ luồng IT bookings; không suy ra mọi biến thể |
| POST | `/households/me/bookings/{bookingId}/financial-entries/{entryId}/reverse` | Đảo dòng thu/hoàn bằng bút toán mới; không xóa lịch sử | Hộ (đúng chủ) | Flutter hộ | Họ luồng IT bookings; không suy ra mọi biến thể |
| GET | `/households/me/financial-entries` | Sổ tiền theo quyền, phân trang | Hộ (đúng chủ) | Flutter hộ | Họ luồng IT bookings; không suy ra mọi biến thể |
| GET | `/admin/financial-entries` | Sổ tiền theo quyền, phân trang | Admin | React Admin | Họ luồng IT bookings; không suy ra mọi biến thể |
| POST | `/bookings/{bookingId}/review` | Khách đánh giá booking hoàn thành; chờ Admin duyệt trước khi công khai | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng IT bookings; không suy ra mọi biến thể |
| GET | `/households/me/reviews` | Đánh giá thuộc hộ và trạng thái kiểm duyệt của đánh giá, phản hồi | Hộ (đúng chủ) | Flutter hộ | Họ luồng IT bookings; không suy ra mọi biến thể |
| PUT | `/households/me/reviews/{reviewId}/reply` | Hộ trả lời đánh giá đã được duyệt; gửi mới hoặc sửa đều chờ Admin duyệt lại | Hộ (đúng chủ) | Flutter hộ | Họ luồng IT bookings; không suy ra mọi biến thể |
| GET | `/public/households/{householdId}/reviews` | Chỉ đánh giá và phản hồi đã được Admin duyệt; điểm trung bình không tính đánh giá chưa công khai | Công khai | Flutter khách | Họ luồng IT bookings; không suy ra mọi biến thể |
| GET | `/admin/reviews` | Hàng đợi kiểm duyệt đánh giá và phản hồi, lọc theo đối tượng và trạng thái | Admin | React Admin | Họ luồng IT bookings; không suy ra mọi biến thể |
| PATCH | `/admin/reviews/{reviewId}` | Duyệt, từ chối, ẩn hoặc khôi phục từng đánh giá/phản hồi; bắt buộc lý do, token và audit | Admin | React Admin | Họ luồng IT bookings; không suy ra mọi biến thể |
| POST | `/admin/bookings/{bookingId}/demo-payments/{intentId}` | Ghi tiền vào mô phỏng trên môi trường kiểm thử cô lập, chống ghi trùng theo mã yêu cầu | Admin | React Admin, chỉ trên demo | IT booking mock + browser 5009 |
| GET | `/me/operations/{key}` | Tra cứu kết quả thao tác của chính tài khoản sau lỗi mạng | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng kiểm trong IT customer-experience |
| GET | `/schedule-requests` | Yêu cầu của khách hiện tại | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng kiểm trong IT customer-experience |
| POST | `/schedule-requests` | Gửi câu hỏi hoặc nhu cầu lịch riêng; chưa giữ chỗ | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng kiểm trong IT customer-experience |
| GET | `/schedule-requests/{id}` | Đọc yêu cầu và hành động hiện được phép | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng kiểm trong IT customer-experience |
| GET | `/households/me/schedule-requests` | Yêu cầu gửi tới hộ của mình | Hộ (đúng chủ) | Flutter hộ | Họ luồng kiểm trong IT customer-experience |
| GET | `/households/me/schedule-requests/{id}` | Đọc yêu cầu và hành động hiện được phép | Hộ (đúng chủ) | Flutter hộ | Họ luồng kiểm trong IT customer-experience |
| GET | `/households/me/schedule-requests/unread-count` | Đếm trao đổi chưa đọc của hộ | Hộ (đúng chủ) | Flutter hộ | Họ luồng kiểm trong IT customer-experience |
| PUT | `/households/me/schedule-requests/{id}/read-state` | Đánh dấu trao đổi đã đọc hoặc chưa đọc | Hộ (đúng chủ) | Flutter hộ | Họ luồng kiểm trong IT customer-experience |
| POST | `/schedule-requests/{id}/withdraw` | Khách rút câu hỏi hoặc phương án đang chờ | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng kiểm trong IT customer-experience |
| POST | `/households/me/schedule-requests/{id}/reply` | Chủ hộ trả lời trao đổi hoặc từ chối yêu cầu | Hộ (đúng chủ) | Flutter hộ | Họ luồng kiểm trong IT customer-experience |
| GET | `/complaints` | Các phản ánh do chính mình gửi | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng kiểm trong IT customer-experience |
| POST | `/complaints` | Báo sai thông tin hoặc phản ánh booking, kể cả trước hoàn thành | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng kiểm trong IT customer-experience |
| GET | `/complaints/{id}` | Chi tiết phản ánh theo quyền | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng kiểm trong IT customer-experience |
| GET | `/admin/complaints` | Admin tiếp nhận phản ánh | Admin | React Admin | Họ luồng kiểm trong IT customer-experience |
| GET | `/admin/complaints/{id}` | Chi tiết phản ánh theo quyền | Admin | React Admin | Họ luồng kiểm trong IT customer-experience |
| POST | `/admin/complaints/{id}/resolve` | Admin cập nhật tiếp nhận hoặc kết quả phản ánh | Admin | React Admin | Họ luồng kiểm trong IT customer-experience |
| POST | `/bookings/{id}/change-requests` | Khách đề nghị đổi ngày/giờ booking CONFIRMED chưa bắt đầu | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng kiểm trong IT customer-experience |
| GET | `/schedule-requests/{id}/proposals` | Các phiên bản phương án và hạn phản hồi | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng kiểm trong IT customer-experience |
| GET | `/households/me/schedule-requests/{id}/proposals` | Các phiên bản phương án và hạn phản hồi | Hộ (đúng chủ) | Flutter hộ | Họ luồng kiểm trong IT customer-experience |
| POST | `/households/me/schedule-requests/{id}/proposals` | Hộ gửi phương án và giữ chỗ chờ khách đồng ý | Hộ (đúng chủ) | Flutter hộ | Họ luồng kiểm trong IT customer-experience |
| POST | `/households/me/schedule-requests/{id}/proposals/quote` | Hộ kiểm tra phương án theo lịch và giá hiện tại | Hộ (đúng chủ) | Flutter hộ | Họ luồng kiểm trong IT customer-experience |
| POST | `/booking-proposals/{id}/accept` | Khách chấp nhận đúng phiên bản; xác nhận hoặc chuyển lịch nguyên tử | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng kiểm trong IT customer-experience |
| POST | `/booking-proposals/{id}/reject` | Khách từ chối phương án và giải phóng phần giữ bổ sung | Khách hoặc HOUSEHOLD dùng vai khách | Flutter khách | Họ luồng kiểm trong IT customer-experience |
| GET | `/households/me/workspace/agenda` | Lịch phòng, dịch vụ, tài nguyên và lịch chặn | Hộ (đúng chủ) | Flutter hộ | IT household workspace |
| GET | `/households/me/workspace/report` | Giá trị đơn, cọc, thực thu, hoàn và khoản chi | Hộ (đúng chủ) | Flutter hộ | IT household workspace |
| GET | `/households/me/workspace/expenses` | Danh sách khoản chi theo ngày | Hộ (đúng chủ) | Flutter hộ | IT household workspace |
| POST | `/households/me/workspace/expenses` | Ghi khoản chi có khóa chống lặp | Hộ (đúng chủ) | Flutter hộ | IT household workspace |
| POST | `/households/me/workspace/expenses/{expenseId}/void` | Loại khoản ghi sai khỏi báo cáo và giữ lịch sử | Hộ (đúng chủ) | Flutter hộ | IT household workspace |
| GET | `/changes` | Chờ tín hiệu thay đổi cho phiên hiện tại | Công khai + chủ thể có phiên | Hai Flutter + React Admin | Unit realtime + probe do đồng bộ API/UI |

## Các cơ chế chính

| Cơ chế | Hành vi thực tế | Hàm/file |
|---|---|---|
| Giá và số tiền | Backend quote từ phòng/slot/offer/hạng mục/phụ phí, kiểm quote token trước khi giữ. Giá theo giờ làm tròn đến đồng, advance demo làm tròn lên bằng BigInt. Balance là phần còn sau phân bổ. Số Admin nhập chỉ là giá trị chuyển tiền mô phỏng. | [servicePrice](../../backend/src/bookings/pricing.js), [createAvailabilityService](../../backend/src/bookings/availability-service.js), [openDemoAdvance](../../backend/src/bookings/demo-payment.js#L67) |
| Xác thực webhook | Chưa có webhook. Endpoint demo-payments dùng JWT Admin, kiểm demo mode và intent đúng đơn. Chưa có VietQR, tài khoản nhận, mã từ SePay hay đối soát nguồn. | [simulatePayment](../../backend/src/bookings/service.js), [router](../../backend/src/bookings/router.js) |
| Sở hữu và vai | Khóa user/session hiện hành, household, booking; kiểm owner, customer hoặc Admin theo hành động. Hộ dùng vai khách có thể là chủ booking của hộ khác. Customer không được chỉnh sổ hộ hoặc ghi demo. | [lockCurrentActor](../../backend/src/auth/transaction.js#L20), [bookingContext](../../backend/src/bookings/service.js) |
| Trạng thái | Booking giữ PENDING khi hộ đồng ý đối với đơn demo. Thanh toán trước đủ chuyển CONFIRMED. Yêu cầu hủy OPEN tạo displayStatus. Payment demo là DTO riêng. | [bookingOf](../../backend/src/bookings/models.js#L35), [transition](../../backend/src/bookings/service.js), [bookingDemoPayment](../../backend/src/bookings/demo-payment.js#L40) |
| Transaction và đồng thời | Một transaction bao gồm intent/chứng từ, đổi booking, lịch sử, audit, thông báo. Lock theo thứ tự tài khoản rồi hộ và booking. Intent/transfer dùng FOR UPDATE để đọc dòng mới sau khi chờ khóa, unique bảo vệ request key. | [databaseAccess](../../backend/src/database.js), [createBookingQueries](../../backend/src/bookings/repository.js), [createBookingPaymentQueries](../../backend/src/bookings/demo-payment.js#L22) |
| Hoàn sổ thủ công | Kiểm expected token, khoản thực thu, hạn mức thỏa thuận và số đã hoàn; tạo dòng mới. Đảo bằng bút toán liên kết, một lần cho mỗi dòng gốc. Không kiểm chứng ngân hàng, không chi tiền qua API và không có chống trùng lệnh giải ngân. | [addEntry / reverseEntry / validateBalances](../../backend/src/bookings/service.js), [ledgerSummary](../../backend/src/bookings/models.js#L10) |
| Tác vụ định kỳ | Worker hết hạn hold và đề xuất, đọc đơn cũng kiểm hết hạn. Demo dùng cùng bộ hết hạn, hạn intent balance là trước giờ bắt đầu. Không có job giải ngân, phân bổ doanh thu, gia hạn hoặc auto-complete 72h. | [startBookingExpiry](../../backend/src/bookings/service.js#L392), [expireRequestProposals](../../backend/src/customers/proposals.js#L24) |
| Snapshot chính sách | Trong demo lưu version/tỷ lệ/phút ở terms snapshot lúc tạo đơn. Booking cũ có snapshot giá/điều kiện, chưa có version phí và mức hoàn theo Master. | [hold](../../backend/src/bookings/service.js), [demoPaymentPolicyOf](../../backend/src/bookings/demo-payment.js#L6) |
| Đổi lịch và phản ánh | Kiểm set cũ, giá, thời gian và trạng thái; ghi phương án/sự kiện. Phản ánh có token/idempotency nhưng không giữ quỹ. | [proposalMethods](../../backend/src/customers/proposals.js#L40), [createCustomerRequestService](../../backend/src/customers/requests.js#L40) |
| Báo cáo thu chi hộ | Chốt theo khoảng ngày địa phương, tách tạo đơn, hoàn thành, thực thu/hoàn và chi phí. Khoản phải hoàn trong report là số dư toàn bộ lịch sử của hộ, không giới hạn kỳ như các chỉ số dòng tiền. | [report](../../backend/src/households/workspace.js#L151) |

Không tìm thấy route nền tảng cho SePay/webhook, invoice/phí kỳ, hoàn tiền qua Nếp, settlement, payout, hold do tranh chấp, công nợ, đối soát ngân hàng, voucher hoạt động hoặc báo cáo doanh thu/lợi nhuận nền tảng.
## API phục vụ, điều chỉnh và tranh chấp

Các API mới dùng dưới `/api/v1` và được bật trong máy chủ kiểm thử với `NEP_TEST_FULFILLMENT=1`.

| Vai | Bề mặt API | Quyền |
|---|---|---|
| Khách | `POST /bookings/{id}/fulfillment/{action}` để lấy mã, báo trễ, xác nhận, đính kèm căn cứ, gửi và phản hồi phản ánh | Khách sở hữu đơn |
| Hộ | `POST /households/me/bookings/{id}/fulfillment/{action}` để nhập mã, ghi kết quả, báo No-show và xử lý phản ánh | Chủ hộ của đơn |
| Admin | `GET /admin/finance/fulfillment-queue`, `POST /admin/finance/fulfillment-policies`, `POST /admin/bookings/{id}/fulfillment/{action}` | Xác minh ngoại lệ, giải quyết hồ sơ hoặc ghi nghĩa vụ hoàn tiền chưa phân bổ đã khớp đúng đơn |
| Tệp bằng chứng | `POST …/fulfillment/images`, `GET …/fulfillment/images/{imageId}` | Người gửi là một bên của đơn; xem ảnh theo đúng vai và đơn |
| Điều chỉnh | Yêu cầu đổi lịch và đề xuất hiện có, tài chính bổ sung dùng `payment_claims` và webhook/Mock chung | Hộ đề xuất, khách chấp thuận |

Danh sách tên action, dữ liệu và báo cáo triển khai. [Swagger](../../backend/src/bookings/openapi.js) · [Giai đoạn 04–05](13_STAGE_04_05.md).
