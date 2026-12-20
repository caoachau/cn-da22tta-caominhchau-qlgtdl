# Nếp · Thanh toán và vận hành tài chính

## Tài chính Nếp. · Giai đoạn 07

Môi trường Mock dùng schema 016 và có báo cáo kinh doanh theo kỳ, chứng từ theo vai, chi phí và hai nguồn voucher. [Chạy demo ba giao diện](../docs/finance-review/FINANCE_DEMO_GUIDE.md) · [API](../docs/finance-review/04_API_INVENTORY.md) · [Giới hạn SePay và vận hành](../docs/finance-review/FINANCE_PRODUCTION_GAPS.md)

## Quyết toán và tiền ra Mock

Migration 014 bổ sung quyết toán theo phiên bản cam kết, lệnh hoàn, lệnh giải ngân, đối soát Mock và công nợ trên sổ chung. Máy chủ kiểm thử bật bằng `NODE_ENV=test`, `NEP_TEST_PAYMENT_PROVIDER=mock`, `NEP_TEST_FULFILLMENT=1` và `NEP_TEST_OUTBOUND=1`. Để giải ngân cho hộ, bật thêm `NEP_TEST_COOPERATION=1` và xác minh tài khoản của hộ trong dữ liệu kiểm thử. [Luồng, cấu hình và minh chứng](../docs/finance-review/14_STAGE_06.md).

## Hiện trạng và phạm vi bản thử

Booking trực tuyến đang dùng `bookings`, `reservation_sets` và `booking_items`. Nhà cung cấp có thể ghi nhận trực tiếp khoản thu hoặc hoàn vào `financial_entries`. Đơn ngoài hệ thống và đơn theo phương án riêng có luồng tạo riêng. Các số liệu này là chứng từ nghiệp vụ của hộ.

Bản thử bổ sung thanh toán mô phỏng cho **đơn trực tuyến mới** trên máy chủ kiểm thử cô lập. `terms_snapshot.contract.demoPaymentPolicy` lưu phiên bản, tỷ lệ và thời hạn của đơn. API và giao diện dùng `payment` riêng cho dữ liệu mô phỏng. Backend hiện dùng `mysql2` và migration SQL. Bản thử mở rộng kiến trúc này thay cho việc chuyển toàn bộ lớp truy cập dữ liệu sang Prisma.

### Luồng đã triển khai

```text
Khách gửi yêu cầu ──> Giữ chỗ ──> Hộ đồng ý phục vụ
                                      │
                                      v
                              Khoản thanh toán trước
                                      │
                              Admin mô phỏng tiền vào
                                 │              │
                             Chưa đủ          Đủ mức trước
                             Giữ chỗ          Xác nhận đơn
                                                │
                                         Khoản còn lại
                                                │
                                         Thanh toán đủ
```

| Tình huống | Xử lý bản thử |
| --- | --- |
| Hộ đồng ý phục vụ | Tạo mã tham chiếu và khoản thanh toán trước. Đơn vẫn giữ chỗ trong lúc chờ. |
| Hạn thanh toán trước | Sớm hơn giữa hạn giữ chỗ ban đầu và thời điểm hộ đồng ý cộng thời hạn cấu hình. Mặc định 30 phút. |
| Tỷ lệ trả trước | Mặc định 30%, làm tròn lên theo đơn vị đồng. Bản thử cho phép mô phỏng thanh toán toàn bộ ngay ở lần đầu. |
| Phần còn lại | Được tạo sau khi đơn xác nhận, hạn trước thời điểm sử dụng đầu tiên. |
| Thiếu hoặc thừa | Tiền thiếu được cộng vào khoản đã trả. Phần vượt giá trị đơn được ghi chưa phân bổ để đối soát. |
| Lặp cùng mã yêu cầu | Giữ một giao dịch. Cùng mã với số tiền khác trả lỗi xung đột. |
| Hết hạn hoặc hủy | Tiền đến được ghi nhận chưa phân bổ. Đơn đã đóng không mở lại. |
| Đang xử lý hủy | Dừng phân bổ giao dịch đến. Giữ chỗ theo quy tắc hủy hiện có. |
| Hoàn thành | Luồng cũ của hộ áp dụng khi khoản mô phỏng đã đủ. Xác nhận phục vụ hai chiều chưa thuộc bản thử. |

Migration `008_booking_demo_payments.sql` bổ sung quan hệ `bookings 1—n booking_payment_intents 1—n booking_demo_payment_transactions`. Giao dịch mô phỏng lưu cả số tiền nhận và số tiền phân bổ kèm người ghi và thời điểm. `financial_entries` tiếp tục ghi sổ thủ công. Với đơn được đánh dấu mô phỏng, backend chặn việc ghi đè bằng chứng từ tiền thủ công và chặn đổi lịch cho đến khi có luồng điều chỉnh khoản thanh toán.

API chi tiết đơn của khách, hộ và admin trả `payment` khi có chính sách mô phỏng. `POST /api/v1/admin/bookings/{bookingId}/demo-payments/{intentId}` chỉ thực hiện trong chế độ demo và kiểm tra quyền admin. Swagger mô tả trường, giao dịch và mã yêu cầu. Tiến trình hết hạn dùng tác vụ booking hiện có.

Migration `009_finance_ledger.sql` bổ sung bút toán đối ứng, nghĩa vụ theo từng nguồn và đơn, phiên bản chính sách cùng cơ chế dành tiền demo. Không chuyển sổ hộ thành tiền nền tảng. Để bật phần sổ tài chính trên máy chủ kiểm thử bên dưới, đặt thêm `$env:BOOKING_FINANCE_LEDGER='demo'` trước khi chạy `ui-server.js`. Có thể xem bút toán trong chi tiết đơn của React Admin. [ERD, API và kết quả kiểm thử](../docs/finance-review/11_STAGE_00_01.md).

Để thử luồng Giai đoạn 02–03, đặt `$env:NEP_TEST_PAYMENT_PROVIDER='mock'` và `$env:NEP_TEST_COOPERATION='1'`. Admin có mục Tài chính trong Đặt chỗ và sổ tiền. Hộ mở Hợp tác và gia hạn trong Quản lý. Adapter SePay Test Mode cần cấu hình riêng. [API, ERD và cấu hình Giai đoạn 02–03](../docs/finance-review/12_STAGE_02_03.md).

Để bật xác thực đến, xác nhận hai chiều, hủy theo chính sách và điều chỉnh lịch có chênh lệch trên máy chủ thử nghiệm, đặt thêm `$env:NEP_TEST_FULFILLMENT='1'` trước khi chạy `ui-server.js`. Đơn mới có lịch và yêu cầu thanh toán do Mock hoặc SePay Sandbox tạo sẽ nhận snapshot chính sách. [API, ERD và nghiệm thu Giai đoạn 04–05](../docs/finance-review/13_STAGE_04_05.md).

## Kiểm thử và xem giao diện

Từ thư mục gốc, khởi động Docker Desktop rồi chạy `npm.cmd run test:db:up`. Bộ kiểm thử thanh toán dùng MySQL kiểm thử.

```powershell
$env:NODE_ENV='test'
node --test --test-name-pattern 'isolated mock payments' backend/test/integration/bookings.test.js
```

Để xem trên ba giao diện, build Flutter vào thư mục riêng và chạy các lệnh ở terminal riêng từ thư mục gốc.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-mobile-web.ps1 -ApiBaseUrl http://127.0.0.1:5009/api/v1 -OutputRoot .cache/finance-mobile
```

```powershell
$env:NODE_ENV='test'
$env:BOOKING_PAYMENT_MODE='demo'
$env:UI_TEST_API_PORT='5009'
$env:UI_TEST_ADMIN_PORT='5186'
$env:UI_TEST_MOBILE_ROOT=Join-Path (Get-Location).Path '.cache/finance-mobile/flutter_khach'
node backend/test/support/ui-server.js
```

```powershell
$env:DEV_API_TARGET='http://127.0.0.1:5009'
npm.cmd run dev --workspace frontend/admin-web -- --host 127.0.0.1 --port 5186 --strictPort
```

```powershell
.\node_modules\.bin\vite.cmd preview --host 127.0.0.1 --port 5187 --strictPort --outDir .cache/finance-mobile/flutter_ho
```

Khách dùng `http://127.0.0.1:5009/mobile/`, hộ dùng `http://127.0.0.1:5187/`, admin dùng `http://127.0.0.1:5186/`. Mỗi lần khởi động máy chủ kiểm thử tạo schema riêng. Với dữ liệu thử, tạo một điểm và phòng đã duyệt, để khách gửi đơn mới rồi để hộ bấm **Đồng ý phục vụ**. Trong **Đặt chỗ và sổ tiền** của admin, mở đúng đơn và bấm **Mô phỏng tiền vào**. Ví dụ với đơn 400.000 đồng, ghi 50.000 rồi 70.000 để xác nhận đơn, sau đó ghi 280.000 vào khoản còn lại. Có thể nhập số tiền khác để thử thiếu hoặc thừa.

## Phần tiếp theo của đặc tả

| Phạm vi | Phụ thuộc và quyết định còn thiếu |
| --- | --- |
| SePay | Chốt Sandbox hoặc phương thức thử, tài khoản nhận, tiền tố mã, chế độ xác thực webhook, bộ lọc và URL backend. Cấu hình bí mật tại backend. Xác thực nguồn gửi, tài khoản nhận, chiều tiền, mã, số tiền và ID giao dịch trước khi phân bổ. |
| Xác thực phục vụ và hoàn thành | Xác nhận khách đến, kết quả từng hạng mục, xác nhận hai chiều, bằng chứng và tác vụ xử lý quá hạn. |
| Quyết toán và chi | Phiên bản chính sách hủy, tiền phải hoàn/trả hộ, giữ tiền khi tranh chấp, phí giao dịch, lệnh hoàn và giải ngân có đối soát. Cần thống nhất biểu phí, nguyên tắc làm tròn, thời hạn tranh chấp và thẩm quyền duyệt lệnh. |
| Hợp tác và gia hạn | Thỏa thuận có phiên bản, hồ sơ xác minh và tài khoản nhận tiền, hóa đơn kỳ phí, thời hạn và quyền nhận đơn mới. Cần chốt biểu phí thực tế và cách áp dụng lên hộ hiện hữu. |
| Vận hành mở rộng | Điều chỉnh đơn, khoản thu bổ sung, giải ngân gộp, công nợ, khuyến mãi và báo cáo theo các mốc tài chính. |

Tài liệu tích hợp cần đối chiếu khi cấu hình [Webhook SePay](https://docs.sepay.vn/tich-hop-webhooks.html) và [khuyến nghị OWASP cho cổng thanh toán](https://cheatsheetseries.owasp.org/cheatsheets/Third_Party_Payment_Gateway_Integration_Cheat_Sheet.html).
