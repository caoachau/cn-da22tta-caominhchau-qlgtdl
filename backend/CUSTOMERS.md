# Luồng khách và yêu cầu gửi hộ dân

Triển khai từ 01/11/2026, kiểm chứng bổ sung ngày 02/11/2026 trên API `/api/v1`, dùng chung cho Flutter khách, Flutter hộ và React Admin. Swagger tại `/api/docs`; hợp đồng JSON tại `/api/openapi.json` theo cấu hình backend. Dùng schema hiện có đến migration `004`; thay đổi này không tạo migration mới và không tự cập nhật cơ sở dữ liệu vận hành.

## Các luồng đã nối

| Luồng | API chính | Hành vi |
|---|---|---|
| Trang hộ, tìm tên khác | GET `/public/households`, `/:id` | Chỉ bản đã duyệt, hộ đang công khai và chủ đang hoạt động; tìm không dấu trong tên, tên khác, địa phương |
| Xác nhận thông tin | GET `/public/information/:type/:id`; POST `/households/me/information/:type/:id/confirm` | Chủ hộ xem lại rồi xác nhận đúng dấu vân tay dữ liệu công khai; thay giá/nội dung làm mất hiệu lực xác nhận cũ |
| Dự toán trước chọn lịch | POST `/public/estimates` | Tối đa 20 dòng, tính cùng hàm giá booking, nhiều hộ được nhưng không giữ chỗ; thiếu giá không tính thành 0 |
| Hỏi dịch vụ/lịch riêng | POST/GET `/schedule-requests`, GET `/:id`; namespace hộ `/households/me/schedule-requests` | Câu hỏi chưa giữ chỗ; hộ trả lời hoặc từ chối. Khách chỉ đọc yêu cầu của mình |
| Phương án | POST hộ `/:id/proposals/quote`, POST `/:id/proposals`; GET hai phía `/:id/proposals` | Báo giá chưa giữ chỗ; gửi phương án mới giữ chỗ. Có thể dùng slot PRIVATE/CLOSED đã xác nhận sẵn sàng |
| Chấp nhận/từ chối | POST `/booking-proposals/:id/accept` hoặc `/reject` | Kiểm đúng phiên bản, quyền, hạn và cam kết gốc; chấp nhận tạo booking CONFIRMED hoặc chuyển lịch trong cùng transaction |
| Đổi lịch | POST `/bookings/:id/change-requests` | Chỉ CONFIRMED chưa bắt đầu, chưa phục vụ, không chờ hủy; hộ lập phương án hoặc từ chối |
| Phản ánh | POST/GET `/complaints`, GET `/:id`; Admin GET `/admin/complaints`, POST `/:id/resolve` | Gửi trước/sau phục vụ; tác giả và Admin được đọc; nội dung kết quả gửi tác giả, không sửa booking hoặc sổ tiền |
| Đối chiếu sau lỗi mạng | GET `/me/operations/:key` | Chỉ kết quả của actor hiện tại, trả con trỏ tới hồ sơ hoặc UNKNOWN; không chạy lại lệnh |

Các request/command dùng strict schema, phân trang có giới hạn, token chống ghi đè và idempotency key. Không nhận tổng tiền hoặc trạng thái do client tự chốt. Tối đa 20 câu hỏi đang mở, 20 phản ánh chưa đóng, 100 phiên bản phương án/yêu cầu và 5 lần giữ đang hiệu lực mỗi khách (gồm booking PENDING và phương án SENT).

## Giữ chỗ và đổi lịch

- Hạn là `min(lần giữ đầu + 24 giờ, lần sử dụng đầu − 2 giờ)`; cần ít nhất 30 phút để gửi. Thay phương án không kéo dài hạn đầu; đổi lịch còn bị giới hạn bởi lịch cũ. Thời gian server là nguồn quyết định.
- Lịch cũ vẫn cam kết trong khi phương án mới giữ bổ sung. Hạng mục không đổi được tính sức chứa một lần. Chấp nhận mới thay reservation set; từ chối/rút/hết hạn chỉ giải phóng phần giữ bổ sung.
- Đổi lịch giữ nguyên hộ, phòng/dịch vụ/offer, người, lượng, số đêm/thời lượng và phụ phí. Không nhận phương án không đổi ngày/giờ. Giá theo lịch mới phải được khách xem và chấp thuận.
- Giới hạn tài chính hiện tại: không gửi/nhận phương án có tổng thấp hơn số thu đã ghi nhận sau các bút toán đảo. Không coi hoàn tiền thực tế là đảo khoản đã thu. Điều chỉnh hợp đồng xuống dưới ngưỡng này cần mở rộng đối soát; không tự tạo khoản hoàn.
- Khách gửi hủy vẫn chờ hộ xác nhận; booking giữ sức chứa theo quy tắc đã chốt. Yêu cầu hủy đóng phương án đổi lịch đang chờ. Không có hủy riêng item hay Admin giao dịch thay hộ.
- Bộ quét 30 giây của server xử lý cả hold booking và phương án hết hạn. Đọc/nhận phương án cũng kiểm hạn; truy vấn khả dụng bỏ qua hold đã quá hạn dù bộ quét chưa chạy. Các bước giữ/chấp nhận/rút/hủy tuân theo khóa người dùng → hộ → booking → request → proposal/set.

Thông tin điểm hẹn và liên hệ công khai được chụp vào snapshot của item mới. Booking cũ không có trường này không được tự gán dữ liệu hiện tại như dữ liệu đã chốt. Phía khách không nhận ghi chú/chứng từ đối soát nội bộ của hộ; tiền hiển thị là khoản hộ đã ghi nhận. Nhận phương án hoặc giải quyết phản ánh không ghi thu/hoàn tiền.

## Flutter và dữ liệu thiết bị

Năm tab: **Khám phá – Đã lưu – Chuyến đi – Yêu cầu – Cá nhân**. Hộ vào **Yêu cầu của khách** để trả lời và lập phương án; quản trị viên vào **Phản ánh**.

Đã lưu chứa tham chiếu công khai trên thiết bị, dùng chung cho người sử dụng thiết bị; chưa đồng bộ tài khoản. Mở lại luôn kiểm tra API, nội dung bị ẩn không tiếp tục hiện giá cũ. Dự toán có số người từng dòng, số đêm/đơn vị/thời lượng/phụ phí, chi phí tự dự kiến, chia đều tham khảo và sao chép bản tóm tắt kèm liên kết công khai.

Chia sẻ dùng URL ổn định dạng `https://<web-app>/#/kham-pha/phong/:id` (tương tự `ho`, `dich-vu`, `diem`). Bản mobile cấu hình `--dart-define=PUBLIC_APP_URL=https://<web-app>/`; bản web có thể dùng origin/path hiện tại. URL không chứa phiên hay liên hệ riêng. Gọi điện/Zalo/chỉ đường chỉ mở khi bấm, đích được kiểm tra; thiếu dữ liệu thì thông báo, không dùng ghim giả.

Nút **Kiểm tra thao tác chưa rõ kết quả** ở Chuyến đi/Yêu cầu đọc nhật ký tối đa 50 mã thao tác theo API và tài khoản. Nhật ký không lưu body, tên/số điện thoại, giá hay token. Sau đóng app, đăng nhập lại đúng tài khoản để tra cứu. UNKNOWN không chứng minh thất bại; không tự tạo lệnh thay thế. Nếu lưu trữ thiết bị không hoạt động chỉ còn phục hồi trong tiến trình. Nhật ký không thay cho sao lưu, không khôi phục đầy đủ biểu mẫu chưa gửi.

## Giới hạn còn lại

- Xác nhận thông tin áp dụng toàn bộ payload từng hộ/phòng/dịch vụ, chưa có nhắc cập nhật hoặc thời hạn riêng cho mỗi trường. Đây là xác nhận của hộ, không phải kiểm tra thực địa.
- Chưa có đồng bộ danh sách lưu, lịch trình nhóm, metadata ngày chụp/nguồn ảnh đầy đủ, bộ lọc khả năng tiếp cận, tuyến mẫu được biên tập, hỏi sản phẩm, bảo lưu cọc UC-39, chat trực tiếp, SMS/push hay cổng thanh toán.
- Cần UAT với người tham gia khảo sát, thiết bị thật, chữ lớn và mạng yếu. Kiểm thử tự động không thay cho nghiệm thu người dùng.

## Kiểm thử

`test/integration/customer-experience.test.js` chạy HTTP + OpenAPI trên MySQL cục bộ tách biệt: công khai/ẩn thông tin, tên khác, xác nhận giá, dự toán, quyền yêu cầu/phản ánh, tranh chấp rút/trả lời, tiền riêng tư, phương án riêng, phiên bản/hạn, đổi lịch/sức chứa, hủy đồng thời, quét hết hạn và phục hồi kết quả.

Flutter có kiểm thử tham chiếu/lưu/URL, yêu cầu/phương án, thử lại cùng lệnh, ẩn dữ liệu khi đổi phiên và nhật ký phục hồi. `frontend/admin-web/e2e/complaints.spec.js` kiểm tra luồng thật trên React/API/MySQL. Cấu hình và lệnh chạy kiểm thử ở [test/README.md](test/README.md).

### Kết quả kiểm chứng ngày 02/11/2026

| Phạm vi | Kết quả |
|---|---|
| Backend unit/HTTP/OpenAPI | 130/130 đạt |
| Toàn bộ tích hợp MySQL tách biệt | 210/210 đạt |
| Chạy lại riêng luồng khách sau bổ sung snapshot/từ chối đổi lịch | 15/15 đạt; phần lớn đã nằm trong bộ tích hợp chung, không cộng lặp |
| Chạy lại hết hạn sau hoàn thiện thông báo | 2/2 đạt |
| Flutter `tourism_ui` | 76/76 đạt; analyze không có lỗi/cảnh báo |
| Hai app Flutter đầu vào | Mỗi app 1/1 kiểm thử đạt |
| React Admin API client | 10/10 đạt |
| Build web | Flutter khách, Flutter hộ và React Admin đều thành công |
| Trình duyệt + API/MySQL thật | 3 luồng đạt: booking nhiều hạng mục/thu–hoàn/hủy; phản ánh Admin; khách đề nghị đổi lịch → hộ gửi phương án → khách chấp nhận |

Kết quả lưu trong `.cache/customer-*.log`, `.cache/host-app-*.log`. Các lần chạy có lỗi đã được sửa hoặc chạy lại; bảng ghi kết quả cuối của từng phạm vi. Bộ tích hợp đầy đủ chứa 14 ca khách tại thời điểm chạy; ca thứ 15 được kiểm chứng trong lần chạy riêng sau đó. UAT và kiểm thử trên điện thoại thật chưa thực hiện.
