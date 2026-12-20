# 11. Kết quả kiểm thử

Kết quả trong tài liệu này thuộc lần rà soát ngày 15/12/2026. [Báo cáo hoàn thiện ngày 16/12/2026](13_PRODUCT_FIXES.md) ghi thay đổi và kết quả chạy lại.

Ngày 15/12/2026, giờ Việt Nam. Build và test từ checkout e5cd9da5ebba35d72c641fa1e7e6a7303c3e47d2. Môi trường kiểm thử MySQL riêng và nguồn thanh toán Mock. Chrome chạy ba giao diện thực. 

**Cách đọc**. PASS là các assertion hoặc bước đối chứng trong phạm vi nêu đã đạt. FAIL là kết quả ghi nhận của ca đã chạy. BLOCKED ghi điều kiện kỹ thuật thiếu khi có bước kiểm không thể tiến hành. NOT RUN ghi phần chủ động ngoài lượt chạy hoặc chưa có đủ minh chứng thực nghiệm. CAPTURED trong chỉ mục là có ảnh ở trạng thái đó.

| Bộ kiểm | Trạng thái | Kết quả và minh chứng |
|---|---|---|
| Backend unit | PASS | 137/137. [Log](evidence/logs/backend-unit.log) |
| React Admin unit | PASS | 12/12. [Log](evidence/logs/react-unit.log) |
| Flutter package widget/component | PASS | 99/99 trên tourism_ui. [Log](evidence/logs/flutter-widgets.log) |
| MySQL integration | PASS | 245/245 PASS, 0 FAIL, 0 bỏ qua. [Log TAP](evidence/logs/mysql-integration.log) |
| Build Flutter Web | PASS | Cả hai app Flutter Web build. [Log](evidence/logs/flutter-web-build.log) |
| Build React Admin | PASS | Vite tạo build. Có cảnh báo chunk/bundle và thời gian plugin; các cảnh báo nằm trong log. [Log](evidence/logs/react-build.log) |
| Fixture và API liên vai | PASS | 12 fixture tạo thành công. 6 cụm cross-role cơ bản + 2 cụm tiến trình/đổi lịch xác minh trực tiếp. [Fixture](evidence/logs/fixtures.log) · [Đối chứng](evidence/json/cross-role.json) · [Đối chứng vòng đời](evidence/json/cross-role-lifecycle.json) |
| Playwright Flutter Web kỳ bàn giao trước | FAIL | 1 PASS, 3 FAIL. Ca hỏi dịch vụ đọc/trả lời và đối chiếu số chưa đọc đạt. Ba timeout gốc được giữ nguyên. [Log nguyên lượt](evidence/logs/inherited-flutter-playwright.log) |
| Các bước thay thế PR-01 đến PR-03 | PASS | 3 điểm tái hiện đạt theo UI hiện hành, với kiểm API kèm theo. Đây là lượt kiểm riêng. [JSON](evidence/json/manual-triage.json) |
| Chụp ba ứng dụng | CAPTURED | Có ảnh trang chính, chi tiết đơn, trạng thái và màn hỗ trợ theo vai. Số ảnh, tên file, kích thước hoặc phiên bản và SHA-256 ở chỉ mục. [Mục lục](evidence/SCREEN_INDEX.md) |
| Thiết bị Android/iPad thật và gián đoạn mạng | NOT RUN | Lượt này chạy Chrome, mô phỏng kích thước điện thoại/tablet. Build Flutter Web không xác minh Android APK hay iPad. [Kết quả ảnh kích thước](evidence/json/responsive-browser-capture.json) |
| SePay trực tiếp, dữ liệu chính, giao dịch tiền thật | NOT RUN | Dựa vào phạm vi Mock đã nghiệm thu. [Tổng quan](01_PRODUCT_REVIEW_SUMMARY.md) |

## Những ca quy định phạm vi

| Mã | Kết quả | Nội dung |
|---|---|---|
| FX-01 | PASS | Mở phòng, availability đúng, quote API, số đơn giữ nguyên. Hỗn hợp hai hạng mục cùng hộ và tạo giữ chỗ đã kiểm qua API. |
| FX-02 | PASS | Đơn xác nhận mở được khi chọn **Sắp tới**; chấp nhận đổi lịch và trả chênh lệch ở ca API riêng. |
| FX-03 | PASS | PATCH hồ sơ, GET đọc lại, tab Chuyến đi trở lại sau khi lưu. |
| FX-04 | PASS | Từ Khám phá mở thông báo. Lượt đầu dò nút khi còn ở Tin nhắn thất bại; ảnh mới xác nhận đường mở đúng. [Thông báo](evidence/screens/customer/c09-thong-bao.png) |
| FX-05 | PASS | Tìm đơn chờ tới/đang phục vụ từ danh sách tất cả đơn. Walkthrough theo bộ lọc ở kích thước tablet bỏ lỡ đường dẫn ban đầu, ảnh điện thoại Web ghi kết quả sau khi dùng đường vào danh sách đầy đủ. |
| FX-06 | PASS | DC-000009 thanh toán Mock, check-in, phục vụ đủ, xác nhận hoàn tất, quyết toán/giải ngân, review kiểm qua API. [JSON](evidence/json/cross-role-lifecycle.json) |
| FX-07 | PASS | Vai hộ ghi đơn trực tiếp; gửi tin và chặn tài khoản ngoài; khách đánh giá, hộ phản hồi và Admin duyệt. |
| UX-03 | FAIL | Tổng quan hộ ngày 15/12 đưa đơn bắt đầu 13/12 vào nhóm đón khách hôm nay và ngày mai. API lọc theo khoảng giao nhau. [Ảnh](evidence/screens/household/h10-phone-overview.png) · [JSON](evidence/json/host-overlapping-arrivals.json) |
| FX-08 | NOT RUN | Chạy nguyên kịch bản giỏ 2 phòng + 1 dịch vụ từ đầu đến cuối, ghi sổ tiền và hủy ngay trong cùng bài test Web. Lượt mới kiểm một điểm UI, hỗn hợp hai hạng mục qua API và hồi quy riêng, giữ nguyên FAIL của bài cũ. |
| FX-09a | PASS | Khách đăng ký trên Web, gửi hồ sơ có avatar và điểm đầu tiên, Admin xem hồ sơ và duyệt, chờ API 200 rồi kiểm vai HOUSEHOLD và điểm công khai. [Đối chứng](evidence/json/household-onboarding-browser.json) |
| FX-09b | NOT RUN | Chạy nguyên bài Web gửi phòng → duyệt → khách khác thấy phòng sau khi hoàn tất hồ sơ hộ. Fixture/API đã kiểm các bước tách. |
| FX-10 | NOT RUN | Chạy toàn bộ menu/trạng thái, tích hợp bản đồ ngoài, tài nguyên ở nhiều điểm, ngắt mạng, polling khi bị đưa xuống nền và hành vi giới hạn trình duyệt. |

Hồi quy phục vụ một phần, phụ phí, lịch chặn, cạnh tranh sức chứa, giữ chỗ khi hủy, lệnh chi và sổ tiền có ca tích hợp riêng trong TAP. Lượt Chrome chụp những phần đi qua được với dữ liệu hiện có, trong đó một số nhánh sâu chưa nhận đủ ảnh ở tất cả trạng thái. [Luồng liên vai](08_CROSS_ROLE_WORKFLOWS.md) · [Chỉ mục TAP](evidence/json/mysql-tap-cases.json) · [Trạng thái máy đọc](evidence/json/test-results.json)

## Chốt kiểm thử ngày 16/12/2026

**Mã chạy và build** `a8a869b0159aa1117fe028e0d5742f364680c83a`. **Mốc tài chính** `e5cd9da5ebba35d72c641fa1e7e6a7303c3e47d2`.

| Bộ kiểm | Kết quả trên mã chốt | Môi trường và minh chứng |
|---|---|---|
| MySQL Integration | 245/245 PASS | MySQL 8.4.11 loopback 3307, harness tạo các schema riêng theo lượt. [Log](evidence/release-2026-12-16/mysql-integration.log) |
| Backend Unit | 137/137 PASS | Node, không dùng DB chính. [Log](evidence/release-2026-12-16/backend-unit.log) |
| Flutter Test | 108/108 PASS | [tourism_ui 106](evidence/release-2026-12-16/flutter-test.log) · [App hộ 1](evidence/release-2026-12-16/flutter-ho-test.log) · [App khách 1](evidence/release-2026-12-16/flutter-khach-test.log) |
| React Unit | 12/12 PASS | React Admin và tiện ích kiểm thử. [Log](evidence/release-2026-12-16/react-unit.log) |
| Playwright | 11 kịch bản duy nhất PASS | Chrome, từng cụm có schema riêng. Cụm đơn đặt trực tiếp 5, Admin 5, và Mock 2. Ca đổi lịch có mặt ở hai cấu hình, được tính một lần. [Dữ liệu theo lượt](evidence/release-2026-12-16/release-results.json) · [JSON ba vai](evidence/release-2026-12-16/booking-cross-role.json) |

Cụm booking trực tiếp và cụm Mock đều hết thời gian khởi động máy chủ thử ở lượt đầu. Hai lượt này chưa chạy assertion. Các lượt sau kéo dài thời gian chờ máy chủ thử, kết quả từng lượt được ghi riêng. Cấu hình bảo mật và rate limiter của ứng dụng được giữ nguyên. Log FAIL lịch sử vẫn ở [bản ghi gốc](evidence/logs/inherited-flutter-playwright.log).

Hai APK debug build từ cùng commit và xác minh chữ ký bằng Android build-tools. API nhúng là `http://10.0.2.2:5097/api/v1` cho Android Emulator. Kiểm thử cài và chạy trên Android thật/AVD ghi **NOT RUN**. [SHA-256 và chữ ký](evidence/release-2026-12-16/apk-manifest.json) · [Hướng dẫn LAN và Emulator](evidence/release-2026-12-16/DEMO_RUN_GUIDE.md)

Demo sử dụng schema Mock riêng với **4 hộ, 8 điểm, 4 phòng, 12 dịch vụ, 4 sản phẩm, 60 khung giờ, 8 đơn thử**. Có gói giá cố định, giỏ kết hợp phòng–ẩm thực–trải nghiệm, bữa hộ chọn món và bữa chọn theo thực đơn. Kiểm HTTP tải được 28 ảnh đại diện nội dung. Chrome đã mở mục danh mục của khách, màn hình quản lý của hộ và đơn mẫu của Admin. Các giai đoạn mẫu gồm xác nhận/thanh toán Mock, giữ chỗ, chờ tiền trước, chờ xử lý hủy, đã hủy và từ chối. [Danh sách mã demo](evidence/release-2026-12-16/demo-manifest.json) · [Đối chứng API](evidence/release-2026-12-16/demo-verification.json) · [Kiểm tra ba giao diện](evidence/release-2026-12-16/demo-browser.json)

Đặt mua sản phẩm, thương mại điện tử/giao hàng, OTP, khôi phục qua email, đăng nhập bên thứ ba và mở rộng tài chính tiếp tục chờ thống nhất phạm vi. SePay trực tiếp, giao dịch thật, iOS/iPad thật và vận hành trên DB chính ở trạng thái **NOT RUN**. Các điều kiện về nhắc việc, vận hành đối soát và chứng từ vận hành thực tế tiếp tục theo `docs/finance-review/FINANCE_PRODUCTION_GAPS.md`.
