# Chạy lại bộ dữ liệu Task 2

Mốc ứng dụng dùng là `027b7731e865b58c7c82e59c49cc62bcb59501a4`. Môi trường hiện tại dùng worktree đã có `.cache/finance-final-verified-checkout` và container test MySQL 8.4.11 `ctp-mysql-test-mysql-1`.

## Kiểm tra đầu vào và chạy trên schema hiện tại

Các lệnh PowerShell dưới đây chạy từ thư mục gốc dự án. Database test phải khởi động và MySQL phải báo healthy.

```powershell
docker start ctp-mysql-test-mysql-1
python task2-data-implementation/validate_design.py

$env:NODE_ENV='test'
$mysqlTest = (docker inspect ctp-mysql-test-mysql-1 | ConvertFrom-Json)[0]
$testPasswordLine = $mysqlTest.Config.Env | Where-Object { $_.StartsWith('MYSQL_PASSWORD=') }
$testPassword = [Uri]::EscapeDataString($testPasswordLine.Substring('MYSQL_PASSWORD='.Length))
$env:TEST_DATABASE_URL = "mysql://ctp_test:${testPassword}@127.0.0.1:3307/ctp_test_control"
Remove-Variable mysqlTest,testPasswordLine,testPassword
$env:NEP_TEST_PAYMENT_PROVIDER='mock'
$env:NEP_TEST_COOPERATION='1'
$env:NEP_TEST_FULFILLMENT='1'
$env:NEP_TEST_OUTBOUND='1'
node --input-type=module -e "import {start,readJson,runtimeFile} from './task2-data-implementation/runtime.mjs'; const x=await readJson(runtimeFile); await start({day:x.day});"
```

Mở PowerShell thứ hai khi API xác nhận run marker.

```powershell
node task2-data-implementation/seed.mjs --verify-only
```

Lệnh trên đọc lại schema và checkpoint hiện có, xuất bảng sai khác theo mã. Trong lượt mới chưa có dữ liệu nghiệp vụ, chạy `seed.mjs --operations` sau khi cài môi trường thử, rồi chạy `verify-demo.mjs`. Hai lệnh đó có đầu ra riêng cho lượt nạp ban đầu, nên giữ các báo cáo của lượt nghiệm thu trước khi chạy ở schema mới. `final-banner.mjs` kiểm danh tính schema và nhận lại ID nếu BN01 đã có với đúng payload, thay vì gửi lại POST. Nếu dependency đã được dọn, dùng `npm.cmd ci --ignore-scripts --no-audit --no-fund` trong worktree chốt trước khi mở API. `--prepare-only` chỉ tạo JSON nội dung từ bộ thiết kế đã kiểm tra.

## Admin chạy chế độ phát triển

```powershell
cd .cache/finance-final-verified-checkout
$env:DEV_API_TARGET='http://127.0.0.1:5098'
$env:VITE_API_BASE_URL='/api/v1'
npm.cmd run dev --workspace frontend/admin-web -- --host 127.0.0.1 --port 5173 --strictPort
```

Đăng nhập Admin bằng `task2-admin@example.invalid`. Mật khẩu ngẫu nhiên của lượt demo nằm trong `.cache/task2-data-implementation/runtime.json`. Mã tài khoản khách và hộ có email tại [data-prepared.json](data-prepared.json). Các tài khoản mô phỏng của cùng lượt dùng mật khẩu thử này. File cục bộ chứa thông tin đăng nhập và session nằm trong vùng Git ignore. Manifest chỉ ghi schema, phiên bản, ngày D và mã băm marker.

## Flutter ở chế độ phát triển

Chạy lệnh trong từng thư mục ứng dụng ở worktree chốt sau khi đã có package graph Flutter. Khách dùng cổng `5005`, hộ dùng cổng `5177`.

```powershell
& 'F:\dev\flutter\bin\flutter.bat' pub get
& 'F:\dev\flutter\bin\flutter.bat' run --no-pub -d web-server --web-hostname 127.0.0.1 --web-port 5005 --dart-define=API_BASE_URL=http://127.0.0.1:5098/api/v1
```

Mở `http://127.0.0.1:5005/` hoặc chạy lệnh trong `flutter_ho` với `--web-port 5177` và mở `http://127.0.0.1:5177/`. Trên máy thử này, bước Flutter Pub báo lỗi quyền tạo symlink Android sau khi đã tải dependency và tạo `.dart_tool/package_config.json`. Khi file đó tồn tại, Flutter Web debug với `--no-pub` đã chạy được ở cả hai app. Tệp biên dịch tạm được dọn sau kiểm thử.

Nhánh kiểm tra H11 và nghiệp vụ lịch sử dùng `node task2-data-implementation/proof-branch.mjs` với cùng biến môi trường test, cổng riêng `5099`. Chạy `node task2-data-implementation/final-proof.mjs` sau khi cổng đó trống để kiểm quyết toán BKD050, tranh chấp BKD045 và phụ phí BKD031–033. Harness sinh một schema mới, kiểm marker trước khi xóa schema do chính lượt chạy tạo. Mã đơn nhánh chỉ dùng để đọc JSON của chính lượt đó. Để trở về bản trình diễn chuẩn, mở lại các app với API cổng 5098 và đăng nhập bằng tài khoản chuẩn.

## Dựng mới hoặc gián đoạn

1. Dựng mới khi chưa có `runtime.json` của lượt hiện tại. Thay lệnh mở API bằng `node --input-type=module -e "import {start} from './task2-data-implementation/runtime.mjs'; await start({day:'YYYY-MM-DD'});"`. Chọn D theo giờ Việt Nam, trước các ca cần quan sát. Harness sinh schema và run marker riêng. Giữ một lượt seed tại một thời điểm.
2. Để tiếp tục, dùng cùng D, schema, commit, marker và SHA-256 của nội dung đã chuẩn bị. Công cụ kiểm lại ID và chủ thể qua API. Các mutation đã xác nhận được bỏ qua. Session còn hiệu lực dùng lại thông qua `/auth/me`.
3. Sau timeout hoặc ngắt giữa chừng, đọc checkpoint cục bộ và xác minh thao tác bằng ID, tổ hợp slot duy nhất, owner hoặc truy vấn đọc. Trường hợp chưa tìm được chứng cứ đủ rõ ghi nhận `uncertain` và cần đối chiếu trước khi gửi lại. Lỗi HTTP 4xx được ghi là từ chối, cho phép thử lại sau khi đã sửa đầu vào hoặc điều kiện.
4. Nếu thay D hoặc mất schema, giữ checkpoint cũ để đối chứng và dùng harness dựng lượt mới tách biệt. Kết quả sau nạp có ID mới. Không chỉnh marker để nối nhầm giữa hai schema. Việc mất lượt chạy theo thời gian như hết hạn hold không thể phục hồi bằng manifest.

Server kiểm Git worktree, Docker bind loopback, MySQL test control, tài khoản DB thử, quyền bootstrap, server UUID, schema và marker. SQL khởi tạo chỉ chạy qua harness trên schema mới. Hồ sơ, nội dung, đặt chỗ và nghiệp vụ dùng API. Admin và chính sách thử ban đầu được bootstrap qua các hàm của harness. Clock hợp tác của H09 và H10 được đưa về thời gian thực ngay sau khi tạo kỳ thử.
