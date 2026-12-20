# Kết quả kiểm thử tài chính

## Mốc kiểm thử Giai đoạn 07

Hồi quy schema 016 đạt **244/244**. Unit backend **137/137**, Flutter **99/99** và React **10/10**. [Ma trận M01–M18 và kết quả kỹ thuật](FINAL_FINANCE_TEST_MATRIX.md) · [Log, JSON, CSV và ảnh](evidence/stage07)

**Giai đoạn 06.** Hồi quy trên bản chụp schema 013 đạt 240/240. Lượt 014 diện rộng đạt 240/241 vì trùng chính sách hợp tác giữa hai bộ dữ liệu thử. Nhóm booking sau khi sửa đạt 48/48. Migration 014 đạt 17/17 ca theo nhóm gồm tạo mới, replay, bảo toàn lịch sử và khóa. Đối chứng tiền ra gồm lệnh Mock hai Admin tranh, tranh chấp trong lúc chi, hoàn sau chi, bù trừ, thu hồi từng phần và dự phòng. [Log, ảnh và JSON](14_STAGE_06.md#kiểm-thử-và-minh-chứng).

**Giai đoạn 04–05.** M04–M06 đã kiểm các số tiền yêu cầu và ranh giới 24/72 giờ ở hàm tính VND. API/MySQL kiểm riêng yêu cầu hủy được gửi trước 48 giờ, hộ phản hồi khi chỉ còn 18 giờ, tỷ lệ vẫn lấy từ lúc khách gửi. M08–M09 kiểm chuyển cam kết, khoản bổ sung và hoàn giảm giá trên đơn Mock. M11–M12 kiểm bằng fixture SePay, gồm giao dịch trước hạn nhưng webhook đến khi đơn đã hết hạn, và truy vấn Sandbox tạm lỗi. M15–M17 có thử nghiệm check-in, xác nhận bất đối xứng và chuyển Admin sau 5 ngày. M18 đạt về quyền xử lý đơn cũ, phần thực chi thuộc giai đoạn sau. [Báo cáo và dữ liệu đối chứng](13_STAGE_04_05.md).

Lượt hồi quy diện rộng đạt 237/237. Các lượt theo nhóm sau đó đạt 46/46 booking và 17/17 migration/ràng buộc trên schema 013. Chrome xác nhận khách lấy mã, hộ nhập mã và Admin thấy khoản tranh chấp trên cùng đơn Mock. [Log kiểm thử](evidence/stage04-05/test-summary.txt).

**Giai đoạn 02–03.** M01 và M02 đạt với Mock trên MySQL. M11 đạt với fixture mô phỏng webhook và API Sandbox v2, đồng thời kiểm tra hai đường nhận trùng chung UUID. M12 đạt với fixture Sandbox và Mock. M18 đã kiểm việc hộ hết hạn vẫn xem và phục vụ đơn cũ; phần lệnh chi của M18 còn NOT RUN. Các dòng dưới đây giữ kết quả kỳ rà soát gốc để đối chiếu. [Báo cáo Giai đoạn 02–03](12_STAGE_02_03.md).

**Cập nhật 12/12/2026.** Giai đoạn 00 đã sửa hai ca hồi quy lệch schema và đạt 232/232 ca MySQL. Giai đoạn 01 kiểm chứng riêng sổ đối ứng, rollback, chính sách thay đổi, quyền theo vai, tính duy nhất của khoản dành tiền và việc tách vốn riêng, công nợ khỏi số tiền của đơn. M12 tiếp tục đạt trong mô phỏng. M11 và M13 giữ NOT RUN theo tiêu chí gốc về webhook và lệnh chi. [Kết quả và giới hạn Giai đoạn 00–01](11_STAGE_00_01.md).

Kỳ rà soát 11/12/2026. Thử nghiệm API, ghi tiền mô phỏng và migration chạy với MySQL kiểm thử cô lập. Việc kiểm tra cổng chính chỉ đọc lịch sử migration. Số tiền trong bảng kỳ vọng lấy từ yêu cầu rà soát, gồm 100.000 đ/tháng và phí giao dịch 3%. Các số đó chưa được áp thành cấu hình vận hành.

`PASS` nghĩa là đã thực thi đúng phạm vi ghi ở cột Actual; `NOT RUN` nghĩa là không có nghiệp vụ hoặc chưa có môi trường để chạy. Một test dữ liệu mô phỏng không thay thế test SePay hoặc tài chính thật.

| Test ID | Kịch bản | Expected | Actual | PASS/FAIL/NOT RUN | Minh chứng |
|---|---|---|---|---|---|
| M01 | Hộ trả một tháng | Thu 100.000 đ, kích hoạt 1 tháng | Chưa có invoice/kích hoạt qua phí | NOT RUN | [DB](03_DATABASE_AND_ERD.md) |
| M02 | Hộ trả trước 12 tháng | Thực thu 1.200.000 đ, phân bổ theo kỳ | Chưa có phân bổ doanh thu trả trước | NOT RUN | [DB](03_DATABASE_AND_ERD.md) |
| M03 | Đơn 2 triệu hoàn thành | Hộ 1.940.000 đ, phí 60.000 đ | Chưa có settlement/fee | NOT RUN | [API](04_API_INVENTORY.md) |
| M04 | Đơn 2 triệu, trước 600.000 đ, hủy sớm | Tự lập hoàn 600.000 đ | Có thể ghi hoàn tay cho đơn thường. Không có máy tính chính sách hoặc hoàn demo | NOT RUN | [Luồng](05_FINANCIAL_WORKFLOWS.md#hủy-hoàn-và-chi-phí-hộ) |
| M05 | Đã trả 2 triệu, hủy [24h,72h) | Hoàn 1.700.000 đ, hộ 300.000 đ | Chưa có chính sách và bồi hoàn | NOT RUN | [Luồng](05_FINANCIAL_WORKFLOWS.md#hủy-hoàn-và-chi-phí-hộ) |
| M06 | Đã trả 2 triệu, hủy <24h | Hoàn 1.400.000 đ, hộ 600.000 đ | Chưa có chính sách và bồi hoàn | NOT RUN | [Luồng](05_FINANCIAL_WORKFLOWS.md#hủy-hoàn-và-chi-phí-hộ) |
| M07 | Hộ hủy trước khi phục vụ | Hoàn toàn bộ, tách bổ sung | Kiểm hủy và trả chỗ trong booking. Không có hoàn toàn bộ tự động | NOT RUN | [IT](evidence/backend-integration.log) |
| M08 | Bổ sung 400.000 đ trên đơn 2 triệu | Phí 72.000 đ, hộ 2.328.000 đ | Đổi lịch cũ không hiện thực phép tính phí/chênh lệch thanh toán | NOT RUN | [Luồng](05_FINANCIAL_WORKFLOWS.md#trao-đổi-đổi-lịch-và-phản-ánh) |
| M09 | Hoàn 500.000 đ trên đơn 2 triệu | Phí 45.000 đ, hộ 1.455.000 đ | Sổ hộ ghi hoàn; chưa có quyết toán lại | NOT RUN | [API](04_API_INVENTORY.md) |
| M10 | Hoàn 500.000 đ sau giải ngân | Thu hồi 485.000 đ, giảm phí 15.000 đ | Chưa có giải ngân/công nợ | NOT RUN | [DB](03_DATABASE_AND_ERD.md) |
| M11 | Webhook gửi lặp | Một giao dịch tài chính duy nhất | Chưa có webhook. Ca cùng key trên endpoint Admin demo được tách ở A02 | NOT RUN | [API](04_API_INVENTORY.md) |
| M12 | Tiền đến sau hết hạn | Không phục hồi đơn | Demo ghi 120.000 đ chưa phân bổ, áp 0, đơn EXPIRED | PASS | [Ca mock trong IT bookings](../../backend/test/integration/bookings.test.js#L95), [log IT](evidence/backend-integration.log) |
| M13 | Hai Admin tranh lệnh chi | Không có hai lệnh chi | Chưa có lệnh chi. Cùng key tiền vào demo không tương đương | NOT RUN | [API](04_API_INVENTORY.md) |
| M14 | Tranh chấp trước chi | Khóa khoản liên quan | Có phản ánh; chưa nối lock khoản tiền | NOT RUN | [Luồng](05_FINANCIAL_WORKFLOWS.md#trao-đổi-đổi-lịch-và-phản-ánh) |
| M15 | Chỉ check-in và hộ xác nhận | Chưa đủ điều kiện chi | Chưa có check-in được xác thực và luật đủ điều kiện chi | NOT RUN | [Rủi ro](08_RISKS_AND_GAPS.md) |
| M16 | Một bên xác nhận, đủ căn cứ, 72h | Xét auto-complete | Chưa có vòng đời này | NOT RUN | [Luồng](05_FINANCIAL_WORKFLOWS.md) |
| M17 | Cả hai chưa xác nhận, 5 ngày | Chuyển kiểm tra ngoại lệ | Chưa có vòng đời này | NOT RUN | [Luồng](05_FINANCIAL_WORKFLOWS.md) |
| M18 | Hộ hết hạn vẫn có tiền phải trả | Được chi nghĩa vụ hợp lệ | Chưa có hợp tác/kỳ/payout | NOT RUN | [DB](03_DATABASE_AND_ERD.md) |
| A01 | Advance thiếu, đủ rồi balance | Thiếu giữ PENDING, đủ chuyển CONFIRMED | IT xác nhận 50.000 + 70.000 qua mức 120.000; browser/DB đơn 400.000 áp thêm 280.000 | PASS | [IT](evidence/backend-integration.log), [API](evidence/booking-projections.json), [DB](evidence/database-review.json) |
| A02 | Hai request demo cùng key đồng thời | Một row, một replay; khác tiền cùng key bị từ chối | Hai trả 200, 1 replay, 1 row; khác số tiền trả IDEMPOTENCY_CONFLICT | PASS | [Test mock](../../backend/test/integration/bookings.test.js#L95) và [log IT](evidence/backend-integration.log) |
| A03 | Demo chuyển thừa và chuyển sau hủy | Giữ tiền dư, không mở lại đơn | Dư 20.000 đ; đơn CANCELLED nhận 400.000 đ để đối soát, không áp khoản | PASS | [IT](evidence/backend-integration.log) |
| A04 | Phân quyền và tách môi trường | Khách không ghi demo, khách khác không đọc; thường không nhận mô phỏng | API trả 403/403/404 theo các nhánh đã test | PASS | [IT](evidence/backend-integration.log), [DB](evidence/database-review.json) |
| A05 | Sổ thủ công hoàn và đảo | Phân biệt nghĩa vụ và tiền chi, không hoàn quá hạn mức | Ca `cash ledger is append only…` và `refund adjustments…` chạy đạt | PASS | [IT](evidence/backend-integration.log) |
| A06 | Hủy thường/đổi lịch | Một hủy hợp lệ, lưu lịch sử set và trả đúng chỗ | Ca hủy/rollback chạy đạt. Qua fixture bổ sung đổi set của cùng đơn, rồi hủy, ghi 120.000 đ hoàn thủ công | PASS | [IT](evidence/backend-integration.log), [Kết quả ba vai](evidence/legacy-workflows.json) |
| A07 | Phản ánh và báo cáo chi phí hộ | Chỉ đúng vai và đúng phạm vi; void giữ lịch sử | Ca complaint/expense/report đạt trên MySQL; API bổ sung xác nhận phản ánh gắn đơn mẫu chuyển RESOLVED, không có dòng chi ngân hàng | PASS | [IT](evidence/backend-integration.log), [Kết quả phản ánh](evidence/legacy-workflows.json) |
| A08 | Ba UI cùng ban ghi | Cùng booking, tổng, xác nhận và số đã áp | Đọc UI/API ở ba vai demo cùng `DC-000001`; DB giữ 3 dòng | PASS | [Browser](evidence/browser-review.log), [API](evidence/booking-projections.json), [DB](evidence/database-review.json) |

### Kiểm thử kỹ thuật

| Hạng mục | Lệnh hoặc cách kiểm | Kết quả | Minh chứng |
|---|---|---|---|
| Backend unit | `npm.cmd test` | 133 pass, 0 fail. Gồm unit migration và OpenAPI. | [Log](evidence/backend-unit.log) |
| Integration/API/Database | `npm.cmd run test:integration` trên Docker MySQL 8.4.11 | **232 ca, 230 pass, 2 fail, 0 skip**. Các ca booking, hủy/hoàn, reschedule, phản ánh, chi phí và kiểm migration dùng cùng suite. | [Log](evidence/backend-integration.log) |
| Booking riêng trước rà soát | `NODE_ENV=test node --test test/integration/bookings.test.js` ở backend | 38 pass, 0 fail. Cùng các ca booking trong full integration, không cộng lại. | [Log phiên trước](evidence/prior-booking-integration.log) |
| Backend kiểm cú pháp | `npm.cmd run check --workspace backend` | Thành công. Đây là kiểm cú pháp; không có lint dự án backend riêng được chạy. | [Log](evidence/backend-check.log) |
| Kiểm tra DB cổng chính | `migrationStatus`, kết nối chỉ đọc và lọc kết quả | 001–007 APPLIED, 008 pending. Demo đọc được 008 và dữ liệu. | [Minh chứng](evidence/database-review.json) |
| Flutter analyze | `dart analyze` trên `bookings.dart`, `customer_workspace.dart`, `host_workspace.dart`, `host_business.dart` | Không có lỗi/warning ở bốn tệp. Không chạy analyze toàn repo Flutter. | [Log](evidence/flutter-analyze.log) |
| Flutter test | `flutter test --no-pub test/bookings_test.dart test/customer_requests_test.dart test/offline_booking_test.dart` trong `tourism_ui` | 24 pass, 0 fail. Ngoài ba file không thuộc lần chạy này. | [Log](evidence/flutter-test.log) |
| React test | `npm.cmd test --workspace frontend/admin-web` | 10 pass, 0 fail. Bao gồm API/client; không thay thế test trình duyệt cho mọi màn. | [Log](evidence/react-tests.log) |
| React build | `npm.cmd run build --workspace frontend/admin-web -- --outDir ../../.cache/finance-review-admin-build` | Thành công. Output cô lập. | [Log](evidence/react-build.log) |
| Flutter web build | `scripts/build-mobile-web.ps1` với API 5009 và thư mục output riêng, phiên trước | Cả hộ và khách build thành công, chạy đúng bản đã build khi chụp. Chưa build APK, iOS hay native. | [Log](evidence/prior-flutter-web-build.log) |
| E2E chọn điểm kiểm | Chrome/Playwright, đầu vào test API + kiểm tra thật ba UI đang chạy | Kiểm ba vai với một đơn thanh toán demo và một đơn sổ hộ đã đổi lịch/hủy/ghi hoàn trong schema khác. Không chạy toàn bộ Playwright workspace hoặc E2E tiền thật, không tính mỗi ảnh thành ca độc lập. | [Ảnh & kiểm chứng](06_UI_REVIEW.md), [Log sổ hộ](evidence/browser-review-legacy.log) |
| Regression | Tính trong Backend integration, Flutter test, React test | Hủy/đổi lịch/thu–hoàn cũ có suite. Không cộng trùng với dòng Integration, Flutter hoặc React. | [IT](evidence/backend-integration.log), [Flutter](evidence/flutter-test.log) |

Trong lần chụp bổ sung đầu tiên, bộ chọn kiểm “Chi phí đã ghi” không khớp cách Flutter nhóm chữ trong cây trợ năng. Sau khi chờ đúng màn, ảnh báo cáo tải được. Không có thay đổi logic hay UI ứng dụng trong lần rà soát.

### Hai lỗi của bộ hồi quy rộng

1. [Survey migration](../../backend/test/integration/survey-migration.test.js#L76) còn kỳ vọng **35 bảng gồm history** và chỉ 5 migration. Schema dựng được trả **42 bảng gồm history**, tương ứng 41 bảng nghiệp vụ trong manifest. Test dừng ở assert số bảng nên phần replay/no-op của riêng ca này chưa được xác nhận. Các ca bảo toàn dữ liệu migration chạy riêng trong cùng suite.
2. [Survey schema](../../backend/test/integration/survey-schema.test.js#L16) đối chiếu mapping cũ với manifest hiện hành. Manifest có 7 bảng chưa trong mapping: `booking_payment_intents`, `booking_demo_payment_transactions`, `chat_threads`, `chat_messages`, `customer_home_banners`, `household_expenses`, `user_notification_preferences`. Cần cập nhật danh mục và kiểm lại ERD trước khi kết luận regression xanh. [Log](evidence/backend-integration.log).
