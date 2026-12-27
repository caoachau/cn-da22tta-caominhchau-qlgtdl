# Nếp · Thanh toán và vận hành tài chính

## Production được bật ngày 21/12/2026

Migration 019 bổ sung bảng bằng chứng giao dịch tiền ra và cho phép lệnh chi mang nguồn PLATFORM_VERIFIED. Database đang dùng đã được sao lưu trước khi cập nhật.

- Admin chốt quyết toán sau khi đơn kết thúc và đủ kết quả phục vụ. Phí lấy từ chính sách đã lưu trong đơn.
- Hộ khai báo tài khoản nhận giải ngân tại Hợp tác và tài khoản nhận tiền. Admin xác minh đúng phiên bản trước khi lập lệnh.
- Admin nhận xử lý lệnh, kiểm tra người nhận và tự chuyển tiền bằng ngân hàng với đúng nội dung lệnh.
- Sau khi chuyển, Admin cung cấp UUID giao dịch SePay và xác nhận đã đối chiếu đúng người nhận. Backend đọc lại giao dịch từ SePay, kiểm tra tài khoản nguồn, chiều tiền ra, số tiền, thời điểm và mã lệnh.
- Giao dịch được lưu duy nhất theo tài khoản nguồn và UUID ngân hàng. Đối soát hoàn tất mới chuyển sổ từ khoản dành sang đã chi. Trạng thái chưa rõ giữ nguyên khoản dành.
- Xác nhận người nhận là bước kiểm tra của Admin. API giao dịch SePay hiện dùng không trả trường người thụ hưởng có cấu trúc để hệ thống tự xác minh người nhận.
- Hệ thống không tự khởi tạo giao dịch ngân hàng. Các luồng kiểm thử sử dụng MySQL cô lập và dữ liệu ngân hàng giả lập.
- Voucher hộ tài trợ dùng được với thanh toán Production. Voucher nền tảng tài trợ, ứng vốn hoàn tiền và thu hồi/bù trừ công nợ vẫn thuộc phạm vi Mock.
- Đặt ngay bằng chuyển khoản Production giữ chỗ tối đa 15 phút, hạn thanh toán kết thúc muộn nhất lúc bắt đầu sử dụng. Khách được đặt sát giờ khi lịch còn chỗ và chưa bắt đầu. Luồng yêu cầu hộ xác nhận tiếp tục áp dụng hạn giữ 24 giờ, mốc trước sử dụng 2 giờ và tối thiểu 30 phút phản hồi.
- Chưa cấu hình thỏa thuận hợp tác Production hoặc tài khoản Admin cho gom lệnh tự động hằng ngày. Đăng ký tài khoản nhận giải ngân không tự phát sinh kỳ phí hay ngăn hộ hiện hữu nhận đơn.
- Webhook còn cần URL công khai. Localhost đang nhận giao dịch bằng Polling.

Các mục Giai đoạn 07 bên dưới lưu lại phạm vi nghiệm thu Mock trước khi bổ sung Production.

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

## SePay API v2 Sandbox qua polling

Chạy từ thư mục gốc dự án. Chế độ này dùng máy chủ kiểm thử loopback, MySQL Docker ở cổng 33307 và schema riêng theo tài khoản Sandbox. Cổng 3307 dành cho MySQL Local của ứng dụng. Máy chủ chính dùng lệnh start hiện hành. Schema Sandbox được giữ lại khi tắt để có thể đọc bù và mở đúng đơn khi khởi động lại. Khi đổi cổng Docker, giữ nguyên volume của Sandbox để khớp định danh server và schema đã lưu.

1. Mở [SePay Test Mode](https://docs.sepay.vn/test-mode.html), thu hồi token từng chia sẻ và tạo token mới trong [API Access](https://docs.sepay.vn/tao-api-token.html).
2. Tạo `.cache/sepay-sandbox/test.env` bằng trình soạn thảo cục bộ và điền các biến dưới đây. Tệp nằm trong vùng Git-ignore. Điền token mới và để trống ID nếu chưa biết. Giữ tệp mẫu theo dõi trong Git ở dạng trống.

```dotenv
NODE_ENV=test
NEP_PAYMENT_MODE=SEPAY_SANDBOX
SEPAY_SYNC_MODE=POLLING
SEPAY_API_TOKEN=
SEPAY_BANK_ACCOUNT_ID=
SEPAY_POLL_SECONDS=10
SEPAY_IDLE_SECONDS=120
SEPAY_MAX_RPS=1
UI_TEST_API_PORT=5010
UI_TEST_ADMIN_PORT=5191
UI_TEST_CUSTOMER_PORT=5192
UI_TEST_HOST_PORT=5193
```

3. Lấy **UUID tài khoản ngân hàng thử** ở Test Mode bằng lệnh PowerShell sau, từ thư mục gốc, trước khi chạy worker. Lệnh chỉ gọi Sandbox một lần, đọc token mới từ tệp cục bộ, in ID, tên ngân hàng và bốn số cuối. Chọn đúng tài khoản thử và điền trường `id` vào `SEPAY_BANK_ACCOUNT_ID`. Tài liệu [API danh sách tài khoản ngân hàng](https://developer.sepay.vn/vi/sepay-api/v2/tai-khoan-ngan-hang/danh-sach).

```powershell
@'
import { createSePayPollingProvider } from './backend/src/finance/sepay-polling.js';
try {
  const token = process.env.SEPAY_API_TOKEN;
  if (!/^[A-Za-z0-9]{64}$/.test(token ?? '')) throw new Error('INVALID_SEPAY_API_TOKEN');
  const provider = createSePayPollingProvider({ token });
  const response = await provider.request('bank-accounts', { per_page: 100, active: 1 });
  if (!Array.isArray(response.data)) throw new Error('SEPAY_INVALID_RESPONSE');
  console.table(response.data.map(({ id, bank_short_name, account_number }) => ({
    id, bank: bank_short_name, last4: String(account_number).slice(-4),
  })));
} catch (error) {
  console.error(/^(?:SEPAY_[A-Z0-9_]+|INVALID_SEPAY_API_TOKEN)$/.test(error.message)
    ? error.message : 'SEPAY_LOOKUP_FAILED');
  process.exitCode = 1;
}
'@ | node --env-file=.cache/sepay-sandbox/test.env --input-type=module
```

4. Khởi động Docker Desktop và máy chủ kiểm thử.

```powershell
npm.cmd run test:db:up
git check-ignore .cache/sepay-sandbox/test.env
npm.cmd run start:sepay-sandbox --workspace backend
```

Dùng bản Flutter Web debug kết nối `http://127.0.0.1:5010/api/v1`. Để máy chủ kiểm thử phục vụ bản debug ở `http://127.0.0.1:5010/mobile/`, đặt biến `UI_TEST_MOBILE_ROOT` tới thư mục đầu ra debug trước khi khởi động. Admin chạy Vite với `DEV_API_TARGET=http://127.0.0.1:5010`, `VITE_API_BASE_URL=/api/v1` và cổng 5191. Môi trường này tạo tài khoản Admin kiểm thử và cơ sở dữ liệu riêng. Tạo khách, hộ và lịch thử trước khi mô phỏng giao dịch.

Có thể chạy trực tiếp ba giao diện debug ở ba terminal riêng từ thư mục gốc. Nếu Flutter đã có trong PATH, thay đường dẫn executable bên dưới bằng `flutter`.

```powershell
# Admin (5191)
$env:DEV_API_TARGET='http://127.0.0.1:5010'
$env:VITE_API_BASE_URL='/api/v1'
npm.cmd run dev --workspace frontend/admin-web -- --host 127.0.0.1 --port 5191 --strictPort
```

```powershell
# Khách (5192)
cd frontend/mobile-app/flutter_khach
& 'F:\dev\flutter\bin\flutter.bat' run -d web-server --web-hostname 127.0.0.1 --web-port 5192 --dart-define=API_BASE_URL=http://127.0.0.1:5010/api/v1
```

```powershell
# Hộ dân (5193)
cd frontend/mobile-app/flutter_ho
& 'F:\dev\flutter\bin\flutter.bat' run -d web-server --web-hostname 127.0.0.1 --web-port 5193 --dart-define=API_BASE_URL=http://127.0.0.1:5010/api/v1
```

Admin thử nghiệm đăng nhập bằng `ui-admin@example.invalid` và mật khẩu `Isolated UI test administrator password`. Tài khoản này nằm trong schema cô lập do máy chủ kiểm thử tạo.

Hộ vào lịch của dịch vụ và chọn **Chế độ đặt cho lịch mới**. Khi tạo từng khung giờ, hộ có thể dùng cài đặt dịch vụ hoặc chọn chế độ riêng. Lịch đã có giữ chế độ hiện tại cho đến khi hộ chỉnh trực tiếp. Hệ thống báo giá theo hộ. Một giỏ của hộ có toàn bộ hạng mục là khung giờ đã bật Đặt ngay sẽ cho chọn trả trước hoặc trả đủ. Giỏ kết hợp phòng hoặc lịch cần hộ xác nhận tiếp tục theo luồng yêu cầu. Mức trả trước lấy từ chính sách đang hiệu lực. Luồng Đặt ngay giữ chỗ tối đa 15 phút và cần đủ thời gian chuẩn bị trước giờ sử dụng.

Khi thấy mã thanh toán trong ứng dụng, sao chép mã và số tiền kỳ này vào [Mô phỏng giao dịch](https://docs.sepay.vn/gia-lap-giao-dich.html) của tài khoản Test Mode. QR mô phỏng chỉ chứa mã và số tiền thử để kiểm tra hiển thị, lưu ảnh và luồng khôi phục. VietQR chuyển khoản qua app ngân hàng cần nghiệm thu riêng với cấu hình test có thể bảo đảm không chuyển tiền thật.

| Kết quả | Cách xử lý |
| --- | --- |
| `INVALID_SEPAY_API_TOKEN` | Kiểm tra biến có được nạp và token mới có đúng 64 ký tự. |
| `INVALID_SEPAY_BANK_ACCOUNT_ID` | Lấy UUID của tài khoản thử từ trường `id`. |
| `SEPAY_HTTP_401` hoặc `403` | Tạo hoặc kiểm tra lại quyền token trong Test Mode rồi khởi động lại. |
| `SEPAY_HTTP_404` | Kiểm tra UUID có thuộc cùng công ty Test Mode với token. |
| `SEPAY_HTTP_429` | Worker lùi lịch theo phản hồi SePay. Theo dõi trạng thái trên Admin. |

Kiểm thử adapter giả lập bằng `node --test backend/test/sepay-polling.test.js`. Kiểm thử giao dịch và khóa worker trên MySQL test bằng `npm.cmd run test:integration`. Lịch sử và mốc đọc nằm trong schema thử. Quay lui bằng cách dừng máy chủ Sandbox và khởi động chế độ Mock đã cấu hình riêng. Giữ các bảng migration 017 nếu cần kiểm toán hoặc chạy lại. Phạm vi này dùng một đầu mối gọi API trên một MySQL cùng IP. Triển khai nhiều MySQL hoặc hệ thống khác cùng IP cần bộ điều tiết dùng chung. [Xác thực và rate limit](https://developer.sepay.vn/vi/sepay-api/v2/xac-thuc) · [Hợp đồng giao dịch v2](https://developer.sepay.vn/vi/sepay-api/v2/giao-dich/danh-sach).

### Kết quả kiểm thử cục bộ

Backend Unit 143/143, Flutter shared 102/102, React Unit 12/12. MySQL Integration lượt đầy đủ đạt 247/248, ca còn lại kiểm tra số bảng theo manifest cũ. Sau khi cập nhật số bảng và khóa ngoại của migration 017, ca này đạt 1/1 khi chạy riêng. Ba ca mới về Đặt ngay, khóa worker và giao dịch UUID đạt 3/3 khi chạy lại. Các kết quả chạy riêng trùng với ca trong bộ đầy đủ.

Kiểm thử hợp đồng polling dùng đồng hồ giả, xác nhận khoảng cách giữa các yêu cầu tối thiểu 1 giây và một chu kỳ đọc khi gọi 20 lần đồng thời. Ca ba trang với 201 giao dịch và lỗi trang hai khôi phục thành công, giữ checkpoint tới khi lưu đủ. Playwright đạt 1/1 cho hành trình Đặt ngay với giao diện khách ở 360, 390, 430 và 1280 px, hộ dân mở chi tiết đơn và Admin xem giao dịch tiền vào. Tiền thử 150.000 đồng được tạo bằng API Mock, số dư 350.000 đồng tự hiện trong giới hạn chờ kiểm thử 20 giây. Tốc độ thực tế khi gọi SePay, QR chuyển khoản qua ngân hàng, Android và SePay Live chưa có kết quả nghiệm thu. Log và ảnh kiểm thử được lưu cục bộ trong `.cache/sepay-*`.

## SePay Production qua VietinBank

SePay Production dùng Backend, tài khoản người dùng, đơn hàng, bảng dữ liệu nghiệp vụ và Financial Ledger hiện hành. Sổ phân biệt nguồn tiền đã xác thực ngân hàng bằng `PLATFORM_VERIFIED`. Khách chọn chuyển khoản VietQR hoặc thanh toán với hộ. Phòng còn trống và khung giờ Đặt ngay mở thanh toán theo chính sách giữ chỗ. Đơn phòng chuyển khoản đang giữ chỗ có thể mở thanh toán đủ ngay từ chi tiết đơn nếu còn đủ điều kiện. Các dịch vụ cần hộ xác nhận mở thanh toán sau khi hộ đồng ý. Đơn đã xác nhận theo phương án riêng hoặc chọn thanh toán với hộ có thể chuyển sang VietQR khi khách chủ động chọn và chưa ghi nhận khoản thu thủ công, chưa phát sinh phục vụ hoặc tranh chấp. Giá và sức chứa được kiểm tra lại tại server, mã QR lấy đúng số tiền kỳ thanh toán theo giá đã chốt, bao gồm các hạng mục và ưu đãi hợp lệ mà báo giá hiện hành hỗ trợ.

Nội dung sử dụng `SEVQR` và mã tham chiếu Nếp duy nhất theo [hướng dẫn VietinBank của SePay](https://docs.sepay.vn/ket-noi-vietinbank.html). Backend tạo ảnh bằng [VietQR của SePay](https://docs.sepay.vn/tao-qr-code-vietqr-dong.html), hoặc mã hóa VietQR trực tiếp nếu dịch vụ ảnh lỗi. Cả hai cách đều đọc lại nội dung QR để kiểm tra BIN, số tài khoản đã xác thực, VND, số tiền, nội dung và CRC trước khi gửi ảnh cho khách. Giao dịch vào được xác minh bằng SePay API v2 và áp dụng trong cùng transaction ghi sổ. Các giao dịch có tiền tố VietinBank nhưng mã thiếu, sai, chuyển muộn hoặc thừa được đưa vào đối soát; giao dịch cá nhân không có dấu hiệu thanh toán Nếp được bỏ qua. Hoàn tiền, giải ngân, quyết toán tự động và Voucher tài trợ Production còn cần triển khai riêng.

### Cấu hình Backend

Thông tin tài khoản, API Token, khóa phục vụ ổn định và khóa Webhook riêng được lưu tại `.cache/sepay-production/production.env`, tệp Git-ignore. Cấu hình hiển thị bên dưới là mẫu trống, không chứa thông tin xác thực thực tế.

```dotenv
NEP_PAYMENT_MODE=SEPAY_PRODUCTION
SEPAY_SYNC_MODE=POLLING
SEPAY_API_TOKEN=
SEPAY_BANK_ACCOUNT_ID=
SEPAY_EXPECTED_ACCOUNT_NUMBER=
SEPAY_EXPECTED_ACCOUNT_HOLDER=
SEPAY_WEBHOOK_KEY=
SEPAY_FULFILLMENT_SECRET=
SEPAY_POLL_SECONDS=10
SEPAY_IDLE_SECONDS=120
SEPAY_MAX_RPS=1
```

Từ thư mục gốc dự án:

```powershell
npm.cmd run db:check --workspace backend
npm.cmd run db:migrate:plan --workspace backend
```

Hai migration thêm chức năng đồng bộ và tiếp nhận Webhook là `017_sepay_polling.sql`, `018_sepay_webhook.sql`. Máy chủ không tự chạy migration. Áp dụng kế hoạch đã đối chiếu đúng database sau khi sao lưu và chủ dự án xác nhận.

Sau khi schema hiện tại đã cập nhật, dừng Backend đang chiếm cổng cùng hệ thống và chạy:

```powershell
npm.cmd run start:sepay-production --workspace backend
```

Lệnh chạy `backend/src/server.js`, đọc `backend/.env` hiện hành và tệp cấu hình SePay cục bộ, giữ cổng và database hiện tại. Chính sách `PLATFORM_VERIFIED` hiện hành yêu cầu thanh toán 100% giá trị đơn theo yêu cầu chủ dự án, hạn Đặt ngay tối đa 15 phút, hạn thanh toán tiêu chuẩn 30 phút, phí giao dịch 3%. Chính sách bảo đảm và hủy được giữ theo cấu hình hiện có. Admin xem các phiên bản tại **Chính sách tài chính**. Khi ngân hàng hoặc chính sách chưa sẵn sàng, lựa chọn thanh toán với hộ tiếp tục hoạt động.

### Webhook và Polling

Khi backend chỉ chạy localhost, worker chủ động gọi API giao dịch v2 qua `https://userapi.sepay.vn/v2`, sử dụng một đầu mối có khóa MySQL và giới hạn chung 1 request/giây. Khách đọc trạng thái đơn qua API nội bộ, Admin nhận thay đổi qua cơ chế thông báo hiện có. Không cần tunnel.

Khi có địa chỉ HTTPS công khai của backend hiện tại, vào SePay > Webhooks và thêm Webhook sự kiện **Có tiền vào**, chọn tài khoản VietinBank đã liên kết, định dạng JSON, xác thực API Key. Điền URL `https://<ten-mien-api>/api/v1/payments/sepay/webhook` và giá trị `SEPAY_WEBHOOK_KEY` từ tệp cấu hình cục bộ. Khóa này dùng riêng cho header `Authorization: Apikey ...`. [Tài liệu Webhook SePay](https://docs.sepay.vn/tich-hop-webhooks.html).

Endpoint ghi nhận một sự kiện hợp lệ vào `sepay_webhook_inbox` trên database hiện hành và trả HTTP 201 sau khi lưu bền vững. Worker đối chứng mã tham chiếu, tài khoản, ngày, số tiền, chiều tiền và mã thanh toán bằng API v2 rồi gọi cùng logic ghi sổ với Polling. UUID giao dịch API v2 là định danh chống trùng. Webhook chưa khớp hoặc thiếu tham chiếu chuyển sang danh sách cần đối soát. Admin xem trạng thái, số lượng và các mục Webhook cần xử lý ở **Giao dịch tiền vào**. Khóa Webhook đã sinh cục bộ; cần URL HTTPS công khai và cấu hình trên SePay để nhận thông báo thực tế.

### Trạng thái kiểm tra ngày 20/12/2026

- API đọc chi tiết tài khoản Production đã xác nhận UUID, tên ngân hàng, số tài khoản, tên người nhận và `active` của tài khoản VietinBank. Thông tin nhạy cảm được giữ tại cấu hình backend.
- MySQL Aiven đã kết nối lại và xác minh TLS. Chủ dự án đã đồng ý sao lưu và áp dụng migration 008–018. Kết quả `db:migrate:verify`: 78 bảng, 78 primary key, 210 foreign key, 233 check, không còn migration chờ.
- Bản sao SQL trước cập nhật `database-backups/aiven-full-2026-12-20T13-01-43-123Z.sql` có SHA-256 `c2ba09168e7887ce50a5152ee0ca07db37b1554745d2612d266808412ac21cf0` và 40 bảng. Đối chiếu 39 bảng nghiệp vụ/lịch sử ngoài schema_migrations giữ nguyên tổng 1.679 dòng. Chưa kiểm thử khôi phục toàn bộ bản sao.
- Đã tạo phiên bản phí `PLATFORM_VERIFIED` và chính sách phục vụ có hiệu lực. Tỷ lệ thanh toán là 100%, giữ các mức phí và điều kiện đã nêu.
- Kiểm tra tĩnh JavaScript, Flutter, React JSX, OpenAPI và manifest migration. Giao dịch thật, khả năng quét QR trên app ngân hàng và Webhook gửi từ SePay sẽ được chủ dự án kiểm thử bằng đơn do chủ dự án tạo.

Ngày 21/12/2026, Backend ở cổng 5000 đã chạy Production với MySQL hiện tại. Worker đã đọc SePay API v2 thành công và lưu checkpoint. Tại thời điểm kiểm tra có 0 khoản phải thu Production, 0 biên nhận Production và 0 Webhook. Bản sao SQL sau cập nhật `database-backups/aiven-production-2026-12-20T13-13-30-099Z.sql` có đủ 78 bảng và SHA-256 `18360556880ea8678b8fb96e646f421f5d6f202fd9430b7214de377e4f0f7274`. Chưa kiểm thử khôi phục toàn bộ.

Các giao diện hiện dùng cùng API `http://127.0.0.1:5000/api/v1`: khách ở `http://127.0.0.1:5005/mobile/`, hộ dân ở `http://127.0.0.1:5177/`, Admin ở `http://127.0.0.1:5173/`. Cả hai bản Flutter Web debug lấy từ mã nguồn cập nhật và CORS loopback đã được kiểm tra. Tại thời điểm này database có 6 hộ, 8 phòng và 14 dịch vụ công khai. Chưa có khung giờ dịch vụ công khai còn đủ thời gian nhận đặt; chủ hộ tạo lịch phục vụ phù hợp và bật Đặt ngay khi sẵn sàng nhận khách.
