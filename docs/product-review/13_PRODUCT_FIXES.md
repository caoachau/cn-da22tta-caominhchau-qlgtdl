# 13. Hoàn thiện chất lượng sản phẩm Nếp.

**Ngày cập nhật** 16/12/2026, giờ Việt Nam. **Môi trường** MySQL thử nghiệm trên loopback, Flutter Web, React Admin và Mock khi cần kiểm thanh toán. **Mốc tài chính đối chiếu** e5cd9da5ebba35d72c641fa1e7e6a7303c3e47d2.

## Thay đổi theo mã

| Mã | Trước | Sau và kiểm chứng | Phần sửa |
|---|---|---|---|
| PR-01 | Test tìm nút Chọn lịch ở phòng và tìm thêm nút Giỏ ngay trong trang giỏ. | Kịch bản dùng Đặt ngay và kiểm từng hàng phòng, giỏ ba hạng mục, lượng booking trước/sau, khả dụng hai phòng, xác nhận, thu–hoàn tiền nguồn trực tiếp và đối chiếu Admin. Có ca riêng cho hai hộ. | bookings.spec.js |
| PR-02 | Test tìm đơn xác nhận khi đang ở Cần xử lý và nhầm vai trò ARIA của chip. | Test chọn Sắp tới, đọc cam kết trước khi khách chấp nhận, dùng hai mốc ngày rõ ràng và kiểm lịch cũ/mới. Có nhánh Mock trả chênh lệch và kiểm lịch trong lúc chờ tiền. | bookings.spec.js, customer_workspace.dart |
| PR-03 | Kịch bản tìm Chuyến đi trên form hồ sơ độc lập và tìm Giỏ trong màn đăng ký hộ. | Test kiểm PATCH và đọc lại tên, trở về thanh điều hướng, xác minh phản hồi duyệt. Kịch bản kích hoạt hợp tác khi test bật Mock và kiểm dịch vụ/lịch công khai sau khi mở. | mobile.spec.js |
| UX-03 | Trang hộ dùng danh sách booking giao khoảng để tính lượt đón khách mới. | Tổng quan phân nhóm theo lịch từng hạng mục. Giờ bắt đầu theo ngày Việt Nam, sử dụng ranh giới đầu có tính và cuối không tính. Đơn hủy/hoàn thành không hiện trong nhóm đang thực hiện, check-in được dùng khi kiểu đơn có xác thực. Lịch tổng thể và thuật toán giữ chỗ dùng điều kiện cũ. | workspace.js, workspace-openapi.js, account_pages.dart, host_business.dart |
| UX khách | Chuyến sắp tới bị khuất khi nhóm mặc định trống. Activity Center ở trên hero và danh mục. | Nhóm hiển thị số từ danh sách gần đây và gợi đường mở chuyến sắp tới. Hero và danh mục đứng trước hoạt động, hai nội dung ưu tiên có lối xem tất cả. Đơn hoàn tất đưa đánh giá lên gần đầu, đơn ưu tiên hoàn đưa phần phục vụ vào mục mở rộng. | customer_workspace.dart, discovery_pages.dart, bookings.dart |
| UX hộ | Lịch ít nhãn lọc, màn chi tiết dịch vụ thiếu chỉ dẫn liên kết. | Có lọc điểm, nguồn và trạng thái trong vùng lịch đã tải. Màn dịch vụ hiển thị điều kiện kế tiếp, vào lịch gắn sẵn dịch vụ và điểm, và mở hợp tác ở cùng ngữ cảnh. | host_business.dart, management.dart |
| UX Admin | Sidebar dài và phải cuộn chi tiết đơn để tới các khối nghiệp vụ. | Có thể thu gọn hai nhóm. Trong chi tiết cùng mã, nút đưa tới thanh toán, quyết toán, hoàn tiền, giải ngân, công nợ, tranh chấp, chứng từ và lịch sử. Giữ trạng thái lọc bằng cách thao tác trong chính trang hiện tại. | App.jsx, Bookings.jsx, app.css |

## Phạm vi kiểm kê, vận hành và quyết định

- Sản phẩm địa phương có catalogue công khai, nội dung và ảnh được xét duyệt. Trang chi tiết mở chat chung của hộ và chia sẻ liên kết. Bảng product_inquiries và định danh quyền sở hữu ProductInquiry tồn tại trong schema. Router đang dùng chỉ công khai/duyệt các revision sản phẩm, không thấy endpoint tạo yêu cầu mua gắn sản phẩm hoặc bảng theo dõi mua hàng trên giao diện. Phạm vi phù hợp với giới thiệu và liên hệ.
- Đăng ký và đăng nhập email/mật khẩu, phiên access/refresh, đăng xuất và đổi mật khẩu hộ có API. Chưa có ca triển khai OTP, quên mật khẩu hoặc OAuth đăng nhập bên thứ ba. Nếu bổ sung sau nghiệm thu, cần quyết định kênh xác thực, cách khôi phục khi mất số điện thoại/email, giới hạn gửi và quy trình liên kết tài khoản.
- Hệ thống báo cáo ba nguồn của hộ dân tiếp tục dùng dữ liệu hiện tại. Quyền thanh toán, Voucher, BALANCE_EXPIRED, chính sách phí và cơ chế giữ chỗ nằm ngoài thay đổi.
- Liên kết Admin được triển khai trong chi tiết đúng mã. Truyền bộ lọc sâu tới từng hàng đợi tài chính độc lập còn cần mở rộng hợp đồng lọc cho các API đang phân trang.
- Các số nhóm Chuyến đi tính từ phạm vi gần đây do API trả cho màn này. Đơn xa hơn vẫn tra được qua Tất cả đơn đặt.
- Các bài kiểm trên thiết bị Android/iPad, SePay trực tiếp và giao dịch tiền thật ghi **NOT RUN** trừ khi có bằng chứng riêng.

## Kết quả kiểm thử

Các lượt chạy giữ 493 ca hồi quy gốc và bổ sung 7 ca Flutter. 11 kịch bản Web có kết quả PASS qua các lượt độc lập, kèm một lượt Mock bổ sung cho kịch bản đổi lịch.

## Cách chạy lại trên dữ liệu thử

- MySQL tích hợp dùng `npm.cmd run test:integration` tại gốc worktree. Harness nhận TEST_DATABASE_URL trỏ tới instance MySQL thử trên loopback 3307 và tạo schema riêng.
- Flutter dùng `flutter test --reporter expanded` ở frontend/mobile-app/tourism_ui. Có sáu ca bổ sung cho biên UTC+7, check-in, phân loại lưu trú và hoạt động, hủy và xác nhận kết quả.
- Playwright chạy bookings.spec.js, nhóm complaints.spec.js + workflows.spec.js và mobile.spec.js trong các lượt có server/schema riêng. Việc tách lượt tránh dồn toàn bộ đăng nhập synthetic vào cùng một giới hạn theo email, giữ nguyên cấu hình limiter của ứng dụng.
- Ca đổi lịch có chênh lệch và ca mở bán chạy với NEP_TEST_PAYMENT_PROVIDER=mock, NEP_TEST_FULFILLMENT=1, NEP_TEST_COOPERATION=1. Thanh toán phí và khoản chênh lệch được ghi qua adapter Mock của môi trường thử.
- Android Debug Bridge không liệt kê thiết bị đã kết nối. Các ca thiết bị thật ghi NOT RUN.

## Phát hiện trong khi chạy lại

- PR-01 đi qua giỏ, xác nhận và ghi thu, nhưng một lượt gửi thỏa thuận hoàn nhận HTTP 409 vì bấm tác vụ tiếp theo trước khi chi tiết nhận mã phiên bản mới. Màn chi tiết hiện khóa thao tác trong lúc mở/lưu chứng từ, nhận chi tiết mới từ response và vô hiệu hóa lượt tải cũ trước khi mở khóa. API vẫn kiểm phiên bản đối với hai phiên khác nhau.
- UX-03 cần đọc giá trị EXISTS và NOT EXISTS như số 0/1 trong dữ liệu của MySQL, gồm cấu hình driver trả số lớn dưới dạng chuỗi. Cách chuyển mới giữ 0 là sai. Lịch tổng thể vẫn đưa khách đang ở vào khoảng giao nhau.
- Kết quả FAIL lịch sử và các lần chạy trung gian vẫn có trong thư mục traces/logs. Kết quả đợt này ưu tiên lượt có cùng mã nguồn và đủ fixture.

## Đối chứng và kết quả đã xác nhận

| Phạm vi | Kết quả | Minh chứng |
|---|---|---|
| MySQL toàn bộ và kiểm lại workspace sau chỉnh cờ | 245/245 PASS trong hồi quy chất lượng, tiếp theo 6/6 PASS riêng workspace trên mã đã chuẩn hóa cờ. | [Hồi quy đầy đủ](evidence/quality/logs/mysql.log) · [Workspace sau sửa](evidence/quality/logs/mysql-agenda.log) · [Kiểu dữ liệu MySQL](evidence/quality/logs/mysql-flags.log) |
| Kiểm thử đơn vị và Flutter | Backend 137/137, React 12/12, Flutter 106/106, gồm 7 ca mới cho phân loại lịch. | [Backend](evidence/quality/logs/unit-final.log) · [React](evidence/quality/logs/react-unit.log) · [Flutter](evidence/quality/logs/flutter-release.log) |
| PR-01, giỏ hỗn hợp hai phòng và một trải nghiệm | **PASS** trên Web. Báo giá và thêm giỏ chưa tạo đơn. Khi giữ chỗ, cả hai phòng đều không còn trống cho khoảng đã chọn. Sau hủy có xác nhận của hộ, phòng mở lại. DC-000001 có ba dòng, 1.100.000 đ tổng, 200.000 đ đã thu, 50.000 đ đã hoàn và 150.000 đ tiền ròng khi đối chiếu. | [Trace](evidence/quality/traces/PR-01-focus.zip) · [JSON ba vai](evidence/quality/json/PR-01-focus-booking-cross-role.json) |
| PR-02, đổi lịch | **PASS** với Web trực tiếp và Web/Mock. Từ Sắp tới vào đơn, hộ gửi phương án, khách chấp nhận và kiểm cam kết. Trong lượt Mock, 400.000 đ ban đầu còn hiệu lực trong lúc chờ khoản chênh lệch. Sau khoản Mock 400.000 đ, đơn thành 800.000 đ, lịch cũ mở lại và lịch mới giữ theo phương án. | [Trace trực tiếp](evidence/quality/traces/PR-02-bookings.zip) · [Trace Mock](evidence/quality/traces/PR-02-mock-final.zip) |
| PR-03, đăng ký, hợp tác và mở bán | **PASS** Web/Mock. Kiểm PATCH và đọc lại hồ sơ, gửi hộ cùng điểm đầu, Admin duyệt, kích hoạt hợp tác, ảnh phòng, phòng và dịch vụ được duyệt, khung giờ xuất hiện trong API công khai và khách vãng lai tìm được phòng có chỗ. | [Trace Mock](evidence/quality/traces/PR-03-mock.zip) · [Log](evidence/quality/logs/e2e-mock.log) |
| Giỏ hai hộ | **PASS**. Hai nhóm báo giá riêng, hai mã đơn riêng, mỗi đơn chỉ chứa phòng của hộ tương ứng. | [Trace](evidence/quality/traces/MULTI-HOST-bookings.zip) |
| UX-03, phân nhóm lịch | **PASS** trên bản Web cuối. Một đơn đã bắt đầu được phân vào đang lưu trú và trả phòng. Đơn chưa bắt đầu chỉ nằm ở nhóm đón khách. Mở thẻ đón khách đi đúng mã đơn. Playwright đặt đồng hồ trình duyệt vào ngày 18/12 để kiểm đủ trạng thái của dữ liệu thử. | [Ảnh trước](evidence/quality/before/UX-03-before.png) · [Ảnh sau](evidence/quality/after/UX-03-arrivals-host-arrivals-and-stays.png) · [Trace lượt cuối](evidence/quality/traces/UX-03-arrivals.zip) |
| Admin, phản ánh và kiểm duyệt | 5/5 **PASS** trong lượt Web riêng. Sidebar và hàng đợi đã kiểm trên desktop, tablet Web và điện thoại Web. Kiểm nút thanh toán và lịch sử chuyển tiêu điểm đúng khối của cùng mã. | [Playwright](evidence/quality/logs/e2e-admin.log) · [Kích thước](evidence/quality/json/admin-responsive.json) · [Liên kết ngữ cảnh](evidence/quality/json/admin-order-anchors.json) |
| Build | React Admin và hai Flutter Web build thành công. | [React](evidence/quality/logs/react-build.log) · [Flutter Web](evidence/quality/logs/mobile-release-build.log) |
| Thiết bị thật, SePay và giao dịch thật | **NOT RUN**. Chrome Web và MySQL tách biệt dùng dữ liệu tổng hợp. | [Kết quả máy đọc](evidence/quality/json/results.json) |

### Ảnh và các phạm vi còn lại

- [Chuyến đi trước](evidence/quality/before/trips-before.png) · [Chuyến đi sau có số lượng](evidence/quality/after/PR-02-mock-final-upcoming-order.png)
- [Admin trước](evidence/quality/before/admin-before.png) · [Sidebar sau trên tablet](evidence/quality/after/admin-tablet.png) · [Nghiệp vụ cùng mã đơn](evidence/quality/after/admin-order-context.png)
- [Khách xác nhận cùng mã](evidence/quality/after/PR-01-focus-guest-confirmed-order.png) · [Hộ đối chiếu khoản ghi nhận](evidence/quality/after/PR-01-focus-household-confirmed-order.png) · [Xác nhận hồ sơ hộ trong lượt Mock](evidence/quality/after/PR-03-mock-household-application-review.png)
- Test tính cạnh tranh sức chứa và khóa chống gửi lặp nằm ở hồi quy MySQL. Test mất mạng khi gửi giỏ, đổi phiên đăng nhập và điều hướng từ thông báo nằm ở Flutter. Lượt này chưa có walkthrough Web riêng cho mọi lỗi mạng, mọi kích thước thiết bị hay mọi trường hợp cạnh tranh giữa hai hộ.
- Bộ lọc lịch áp dụng cho các sự kiện đã tải trong vùng đang xem. Hai tab tài chính và quản trị vẫn độc lập. Liên kết ngữ cảnh truy cập dữ liệu của đúng đơn trong chi tiết, còn lọc sâu sang từng trang tài chính độc lập ghi ở phần phạm vi.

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
