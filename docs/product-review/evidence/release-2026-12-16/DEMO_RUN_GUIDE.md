# Chạy bản trình diễn Nếp. ngày 16/12/2026

Mã nguồn dùng để chạy và build là `a8a869b0159aa1117fe028e0d5742f364680c83a`. Mọi tài khoản, địa chỉ đón, đơn và dòng tiền trong demo đều là dữ liệu thử. Trình diễn dùng ảnh minh họa có sẵn trong dự án.

## Khởi động API và dữ liệu demo

Mở PowerShell tại worktree đúng commit và để cửa sổ API mở trong khi chuyển vai. Nếu Docker đã chạy container test ở cổng 3307, sử dụng instance đó. Script dùng harness tạo schema thử riêng. Nếu đã giải nén ZIP sang thư mục khác, chỉnh `$demo` trỏ đến thư mục `demo` đã giải nén. Trong phiên bàn giao có thể mở worktree bằng `Set-Location -LiteralPath "F:\1. Đang lam\CN- QLDL\.cache\finance-final-verified-checkout"`.

```powershell
$repo = (Get-Location).Path
$demo = 'F:\1. Đang lam\CN- QLDL\.cache\quality-close-2026-12-16\demo'
npm.cmd run test:db:up
powershell -NoProfile -ExecutionPolicy Bypass -File "$demo/start-nep-demo.ps1" -Repository $repo
```

PowerShell khác dùng cùng thư mục làm việc và biến đường dẫn để kiểm tra sức khỏe rồi nạp fixture một lần vào phiên demo rỗng.

```powershell
$repo = (Get-Location).Path
$demo = 'F:\1. Đang lam\CN- QLDL\.cache\quality-close-2026-12-16\demo'
Invoke-RestMethod 'http://127.0.0.1:5097/api/health'
node "$demo/seed-nep-demo.mjs" $repo
```

Seed khóa cứng API loopback 5097 và kiểm nguồn Mock trước khi tạo nội dung. Tắt cửa sổ API sẽ kết thúc phiên demo. Mở phiên demo mới rồi chạy seed lại để tái tạo. Thay đổi lịch thử theo ngày chạy được tính tại thời điểm nạp. Tệp demo-manifest.json ghi mã hộ, mã đơn và lịch do API trả về.

## Mở ba giao diện trên Web

Trong PowerShell tại đúng worktree, build hai Flutter Web cùng API demo.

```powershell
$web = Join-Path (Get-Location) '.cache/release-demo-web'
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-mobile-web.ps1 `
  -ApiBaseUrl 'http://127.0.0.1:5097/api/v1' -OutputRoot $web
```

Truyền `-MobileWebRoot "$web/flutter_khach"` cho script khởi động API **trước khi nạp dữ liệu lần đầu**. Trang khách ở [http://127.0.0.1:5097/mobile/](http://127.0.0.1:5097/mobile/). Tại cửa sổ khác chạy Admin và hộ dân. Biến `$web` phải được khai báo lại trong cửa sổ mới.

```powershell
$env:DEV_API_TARGET='http://127.0.0.1:5097'
npm.cmd run dev --workspace frontend/admin-web -- --host 127.0.0.1 --port 5257 --strictPort
```

```powershell
$web = Join-Path (Get-Location) '.cache/release-demo-web'
.\node_modules\.bin\vite.cmd preview --host 127.0.0.1 --port 5267 --strictPort --outDir "$web/flutter_ho"
```

- Khách Web [5097/mobile](http://127.0.0.1:5097/mobile/)
- Hộ dân Web [5267](http://127.0.0.1:5267/)
- React Admin [5257](http://127.0.0.1:5257/)

Khách thử là `khach1.nepdemo@example.invalid` đến `khach3.nepdemo@example.invalid`. Hộ thử dùng `conchim.nepdemo@example.invalid`, `longtri.nepdemo@example.invalid`, `khmer.nepdemo@example.invalid` hoặc `badong.nepdemo@example.invalid`. Mật khẩu chung của khách và hộ thử là `NepQuality2026!Demo`. Admin thử là `ui-admin@example.invalid`, mật khẩu `Isolated UI test administrator password`. Chỉ dùng các tài khoản này cho fixture cô lập.

## Android Emulator và điện thoại thật

APK giao kèm là hai bản debug với API `http://10.0.2.2:5097/api/v1`. Android Emulator dùng 10.0.2.2 để truy cập PC đang chạy harness. Mở AVD rồi kiểm `adb devices -l`. Từ đường dẫn bộ bàn giao, cài mỗi APK bằng `adb install -r <tệp APK>`. Mở lần lượt hai app, đăng nhập hai vai thử và đối chiếu mã đơn trong manifest.

Điện thoại thật phải build debug lại theo IPv4 LAN của PC và cổng chuyển tiếp API, ví dụ 5240. Trong mạng Wi-Fi thử, mở Vite proxy với DEV_API_TARGET là `http://127.0.0.1:5097`, host là IPv4 LAN và port 5240. Kiểm `/api/health` qua trình duyệt điện thoại trước khi build. Sau đó dùng script APK với `-ApiBaseUrl 'http://<IPv4-PC>:5240/api/v1'` và một thư mục đầu ra riêng. Hướng dẫn chi tiết nằm ở `docs/finance-review/ANDROID_LAN_TEST_GUIDE.md` trong repository. Cấu hình firewall LAN cần người vận hành xác nhận trên mạng thử.

Xác minh mã băm bằng `Get-FileHash -Algorithm SHA256 <tệp APK>` rồi đối chiếu `SHA256SUMS.txt`. Dùng `apksigner verify --verbose --print-certs <tệp APK>` từ Android build-tools và đối chiếu dấu vân tay chứng chỉ trong `apk-manifest.json`. Ghi riêng kết quả xác minh chữ ký, cài app và thao tác thực tế trên máy. Điều hướng khách, hộ, kiểm mạng và liên vai trên Android hiện là **NOT RUN** khi chưa có thiết bị hoặc AVD.
