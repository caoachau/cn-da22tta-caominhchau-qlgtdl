# F3 · Hồi quy cuối

## Source Freeze · Môi trường và các lượt chạy

Kiểm trên bản Flutter Web debug, React Admin qua Vite và Chrome. Thanh toán đơn, phí kỳ và giải ngân dùng Mock với schema MySQL do bộ kiểm thử cô lập. Các lượt chạy dùng cùng bản vá `host_cooperation.dart`, được chốt tại `5e7d585ae836f6c307dd865d3c01410143f6997e` sau khi kiểm xong. Mỗi ca chỉ được tính một lần. [Kết quả từng ca](evidence/freeze/results.json)

| Bộ | Kết quả | Minh chứng |
|---|---:|---|
| MySQL Integration | 246/246 | [TAP của lượt đầy đủ](evidence/freeze/mysql.tap) |
| Backend Unit | 137/137 | [TAP](evidence/freeze/backend-retry.tap) |
| Flutter Test | 109/109 | [Chung 107](evidence/freeze/flutter-tourism_ui.log) · [Khách 1](evidence/freeze/flutter-flutter_khach.log) · [Hộ 1](evidence/freeze/flutter-flutter_ho.log) |
| React Unit | 12/12 | [TAP](evidence/freeze/react.tap) |
| **Tổng hồi quy** | **504/504** | Bốn bộ trên, mỗi ca tính một lần. |
| Playwright baseline | 16/16 | [Kết quả đối chiếu theo tên](evidence/freeze/results.json) |
| Playwright F3.1 | 9/9 | [Kết quả đối chiếu theo tên](evidence/freeze/results.json) |
| Playwright F3.2 | 4/4 | [Kết quả đối chiếu theo tên](evidence/freeze/results.json) |
| **Tổng Playwright** | **29/29** | Ca kích hoạt hộ bao gồm kiểm rời màn trong lúc tải. [Đối chứng](evidence/freeze/onboard-retry-freeze-cooperation-navigation.json) |

Lượt kích hoạt hộ đầu tiên gặp lỗi ở bộ chặn request của Playwright lúc tháo trình chặn. Lượt kiểm lại chờ handler kết thúc sau khi thả phản hồi. Giữ kiểm tra không có `pageerror`, so khớp trạng thái sau quay lại và thêm đối chiếu dữ liệu khi rời màn hình giữa lúc tải. [Lượt đầu](evidence/freeze/onboard-ui.log) · [Lượt đạt](evidence/freeze/onboard-retry.log)

Lượt Backend Unit đầu tiên thiếu log mong đợi trong ca khởi động tiến trình con. Cả bộ 137 ca đạt ở lượt tuần tự sau đó. Một ca Admin gặp `ECONNRESET` và chạy lại độc lập. Ca check-in đầu tiên không bấm được mục Tất cả trong Flutter Web. Lượt sau mở đúng đơn qua mục Sắp tới và giữ các kiểm tra xác thực đến, phục vụ và hoàn thành. [Backend đầu](evidence/freeze/backend.tap) · [Backend đạt](evidence/freeze/backend-retry.tap) · [Admin](evidence/freeze/admin-reject-retry.log) · [Check-in](evidence/freeze/fulfillment-retry.log)

## F3.2 · Mã và cách đếm

Mã ứng dụng trên `5570af8b729983c72838012b725c4fa081adc8c9`. Commit chốt `9a25d9bd1e04aabfb218ebfd2f6a08eae78428e8` sửa dữ liệu thời gian và assertion mã lỗi của đúng một ca kiểm thử mới. Mã ứng dụng từ các lượt hồi quy và lượt cuối giống nhau. Các nhóm Chrome chạy các schema MySQL riêng, với Flutter Web debug trỏ API loopback và thanh toán Mock. [Kết quả từng lượt](evidence/f32/results.json)

| Bộ | Kết quả đã kiểm | Minh chứng |
|---|---|---|
| MySQL Integration baseline | 245/245 | Lượt đầy đủ có 246 ca. Cả 245 ca kế thừa PASS, ca mới gặp trùng mốc hiệu lực của fixture và được kiểm lại riêng. [TAP đầy đủ](evidence/f32/mysql.tap) |
| Backend Unit | 137/137 ở lượt tuần tự | [TAP](evidence/f32/backend-retry.tap) · [Lượt đầu](evidence/f32/backend.tap) |
| Flutter Test | 109/109 | [Chung 107](evidence/f32/flutter-tourism_ui.log) · [Khách 1](evidence/f32/flutter-flutter_khach.log) · [Hộ 1](evidence/f32/flutter-flutter_ho.log) |
| React Unit | 12/12 | [TAP](evidence/f32/react.tap) |
| Playwright baseline | 16/16 theo tên duy nhất | [Kết quả từng ca](evidence/f32/results.json) |
| Playwright bổ sung F3.1 | 9/9 theo tên duy nhất | [Kết quả từng ca](evidence/f32/results.json) |
| Playwright mới F3.2 | 3 PASS, 1 FAIL | PASS khôi phục giải ngân và hai nhánh phụ phí cả hai ứng dụng. Ca kích hoạt hộ đi hết nghiệp vụ trên UI và FAIL kiểm tra page error ở lúc quay về. [Kết quả liên vai](06_CROSS_ROLE_E2E_RESULTS.md) |
| MySQL · kiểm soát giải ngân mới | 1/1 ở lượt tách fixture | Kiểm quyền khách và Admin chỉ đọc, người nhận chưa xác minh, đổi tài khoản sau xem lại, số tiền do trình duyệt gửi trái hợp đồng, chọn trùng, gửi lại cùng khóa, khóa do tranh chấp. [TAP cuối](evidence/f32/payout-guardrails.tap) · [Log fixture cũ](evidence/f32/payout-focused-final.tap) |

Tổng bốn bộ **503/503 ca baseline + 1/1 ca MySQL mới** theo hai lượt. Lượt tách chỉ thay ngày hiệu lực fixture và kiểm đúng mã lỗi của API cho dữ liệu sai. Số ca không tính lặp giữa các lượt.

Ca đơn trực tiếp trước đây dùng ngày hiện tại mặc định. Khi chạy sau giờ nhận phòng, API trả hết điều kiện đúng nghiệp vụ. Lượt đạt chọn ngày tương lai bằng lịch Flutter, rồi kiểm phòng còn chỗ trước khi ghi đơn và bị chiếm sau khi ghi. [Lượt đầu](evidence/f32/final-direct.log) · [Lượt đạt](evidence/f32/offline-verified.log)

Lượt chấp thuận phụ phí F3.1 dùng chung đồng hồ kiểm thử giữa booking và đề xuất. Lượt có `ECONNRESET` được giữ, lượt cô lập sau đó PASS. Nhánh F3.2 còn kiểm riêng thao tác hộ tạo đề xuất bằng UI. [Lượt gián đoạn](evidence/f32/final-sync-supplement.log) · [Chạy lại baseline](evidence/f32/supplement-baseline-accept.log) · [Thao tác UI](evidence/f32/supplement-retry.log)

## F3.1 · Lượt chạy mới

Ứng dụng ở `bba4e3765c5b42f4cdcc520a670f83329fc6e71a`. MySQL khởi tạo schema test bằng harness hiện có. Các ca Playwright dùng Chrome và Flutter Web debug tạm. Mỗi lượt dùng schema riêng và một worker. Các lượt tài chính dùng Mock. Rate limiter giữ nguyên theo ứng dụng.

| Bộ | PASS | FAIL / SKIP | Minh chứng |
|---|---:|---:|---|
| MySQL Integration | 245/245 | 0 / 0 | [TAP](evidence/f31/mysql.tap) |
| Backend Unit | 137/137 | 0 / 0 | [TAP](evidence/f31/backend.tap) |
| Flutter Test | 109/109 | 0 / 0 | [Chung 107](evidence/f31/flutter-tourism_ui.log) · [Khách 1](evidence/f31/flutter-flutter_khach.log) · [Hộ 1](evidence/f31/flutter-flutter_ho.log) |
| React Unit | 12/12 | 0 / 0 | [TAP](evidence/f31/react.tap) |
| **Tổng bốn bộ** | **503/503** | **0 / 0** | 502 baseline và một ca Flutter về chênh giá |
| **Playwright baseline** | **16/16** | **0 / 0 ở lượt đạt cuối** | [Tên ca, kết quả từng lượt, SHA-256 báo cáo nguồn](evidence/f31/results.json) |
| Playwright bổ sung | 9/9 | 0 / 0 ở lượt đạt cuối | Các bước sử dụng API được ghi theo từng ca. [Kết quả liên vai](06_CROSS_ROLE_E2E_RESULTS.md) |

Hai ca FAIL của F3 đã chạy lại và đạt. Ca đăng ký hộ hoàn tất mà không phát sinh page error. Ca chênh giá dùng ảnh chụp từ Chrome để kiểm ba số tiền sau các lần làm mới, đồng thời kiểm nút gửi buộc xác nhận và việc khôi phục đơn khi mất phản hồi. [Lượt Mock](evidence/f31/mock.log) · [Lượt khôi phục đạt](evidence/f31/recover-verified.log) · [Ảnh chênh giá](evidence/f31/quote-change-visually-confirmed.png)

Kết quả tính theo tên ca, mỗi tên tính một lần trong bộ tương ứng. Các log FAIL lịch sử và lỗi của từng lượt F3.1 vẫn có trong minh chứng. [Chi tiết hành trình](06_CROSS_ROLE_E2E_RESULTS.md) · [Lượt FAIL ban đầu của F3.1](evidence/f31/recover.log)

Các ca bổ sung dùng cùng code ứng dụng. Lượt phụ phí chấp thuận đầu tiên sử dụng đồng hồ Mock cho booking, còn yêu cầu điều chỉnh lấy giờ MySQL thật, làm thời hạn thanh toán lệch trong harness. Lượt `sync-supplement` đồng bộ hai đường đọc giờ trong máy chủ kiểm thử tạm, giữ nguyên thời hạn nghiệp vụ và toàn bộ assertion. Lượt gộp tài chính gặp 429 khi tài khoản Admin thử đăng nhập nhiều lần. Các lượt sau dùng schema và tiến trình độc lập. [Lượt lệch đồng hồ](evidence/f31/close-supplement.log) · [Lượt kiểm lại](evidence/f31/sync-supplement.log) · [Lượt gặp 429](evidence/f31/review.log)

## Baseline F1–F3

Toàn bộ lượt dưới đây chạy trên source commit 027b7731e865b58c7c82e59c49cc62bcb59501a4. MySQL 8.4.11 trên Docker loopback, Node 22, Flutter Web debug và Chrome. Cấu hình rate limiter và bảo mật giữ theo mốc ứng dụng.

| Bộ | Baseline | PASS lượt cuối | FAIL / SKIP | Minh chứng |
|---|---:|---:|---:|---|
| MySQL Integration | 245 | 245 | 0 / 0 | [TAP đầy đủ](evidence/mysql-retry.tap) |
| Backend Unit | 137 | 137 | 0 / 0 | [TAP](evidence/backend-unit.tap) |
| Flutter Test | 108 | 108 | 0 / 0 | [Chung 106](evidence/flutter-tourism_ui.log) · [Khách 1](evidence/flutter-flutter_khach.log) · [Hộ 1](evidence/flutter-flutter_ho.log) |
| React Unit | 12 | 12 | 0 / 0 | [TAP](evidence/react-unit.tap) |
| **Tổng theo baseline** | **502** | **502** | **0 / 0** | [JSON](evidence/regression-results.json) |

MySQL lượt ban đầu bị ngắt khi còn đang chạy. Ghi lại tới ca 193 và chưa có footer của runner. Kết quả đó được giữ nguyên và không cộng vào 502. Lượt đầy đủ chạy khoảng 24 phút với các phép kiểm migration trên schema do harness tạo. [TAP lượt bị ngắt](evidence/mysql-integration.tap)

## Playwright và các phép thử bổ sung

Playwright có **14 PASS, 2 FAIL theo 16 tên kịch bản duy nhất**. Cụm Admin chạy 5 bài. Cụm booking ghi thu trực tiếp chạy 6 bài. Cụm Mock chạy 3 bài, trong đó đổi lịch xuất hiện ở cả hai cụm. Các lượt riêng bổ sung một phòng Mock, mất phản hồi và đơn trực tiếp. Hai FAIL còn lại là ca kết hợp kiểm chênh giá và ca gia nhập có page error sau khi các assertion nghiệp vụ đã chạy. [Theo từng bài](evidence/playwright-results.json) · [Log Admin](evidence/playwright-admin.log) · [Log booking](evidence/playwright-booking.log) · [Log Mock](evidence/playwright-mock.log)

- Admin chạy cổng 5256 và API 5086. Cụm trực tiếp chạy 5257/5000. Cụm Mock và triage dùng 5258/5000 theo lượt; Mock bật hợp tác, fulfillment và tiền ra mô phỏng. Ca check-in dùng file đồng hồ riêng. Mỗi lượt khởi tạo schema riêng, tên schema tạm không phải ID đơn của schema chuẩn.
- Playwright chạy một worker, không tự retry. Các lượt sửa fixture có tên báo cáo riêng. Trình duyệt khách dùng một bản biên dịch debug tạm thời, hai ca quan sát app dùng máy chủ phát triển. Giữ test backend và Git ở cùng một commit.

Tám ca UI bổ sung trên dữ liệu Task 2, hai ca mô phỏng lỗi mạng/ảnh trên Chrome, 11 đối chứng API và hai nhánh HTTP Task 2 được báo riêng. Hai nhánh xác minh H11, xác thực đến, phục vụ một phần, đánh giá, phụ phí, tranh chấp, quyết toán và giải ngân. Hạn chế theo chức năng ở bảng 12 hành trình. [Trình duyệt](evidence/runtime-ui.json) · [Biên](evidence/browser-boundaries.json) · [API](evidence/api-and-performance.json) · [Kết luận liên vai](06_CROSS_ROLE_E2E_RESULTS.md)

Phiên này không có kết nối điều khiển Chrome bản desktop qua native pipe. Đã quan sát trực tiếp ảnh từ Chrome chạy thật để xác nhận bố cục 360 px, ảnh banner, nội dung giỏ và hai lỗi hiển thị. Các thao tác là kịch bản trình duyệt với UI thực; kiểm nhập liệu thủ công trên thiết bị vẫn là NOT RUN. [Flutter khách 360 px](evidence/customer-discovery-360.png) · [Flutter hộ 360 px](evidence/household-experiences-360.png) · [Admin desktop](evidence/admin-banner-scheduled.png)
