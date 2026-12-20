# Kiểm thử hai APK Nếp. trên điện thoại Android qua LAN

Bản chốt 15/12/2026 đã build và xác minh chữ ký hai APK debug. Các APK minh chứng dùng `10.0.2.2`, địa chỉ dành cho Android Emulator. Khi thử trên điện thoại thật, build lại với IPv4 của máy chạy API. Cài đặt, mở ứng dụng và chạy các luồng trên thiết bị vẫn là `NOT RUN`.

## 1. Chạy API Mock và nối mạng

1. Mở [hướng dẫn chạy demo](FINANCE_DEMO_GUIDE.md) và khởi động Docker MySQL cùng máy chủ thử ở `127.0.0.1:5072`. Có thể dùng cổng `5074` nếu môi trường Mock đã chạy ở đó. Giữ nguyên các cờ Mock, hợp tác, xác thực phục vụ và tiền ra. Máy chủ Mock tạo schema thử khi khởi động. Giữ cửa sổ đó mở để tiếp tục dùng cùng dữ liệu khi chuyển vai.
2. Cho điện thoại và PC vào cùng mạng Wi-Fi tin cậy. Trên PC chạy `ipconfig`, lấy **IPv4 Address** của bộ điều hợp đang kết nối Wi-Fi hoặc Ethernet. Trên điện thoại xem địa chỉ IP trong thông tin mạng Wi-Fi. Tránh mạng khách có cách ly thiết bị.
3. Trong PowerShell thứ hai tại thư mục gốc, thay `192.168.1.25` bằng IPv4 của PC. Đổi `$mockPort` sang `5074` nếu đang dùng cổng đó. Vite chuyển yêu cầu `/api` từ LAN đến API Mock đang lắng nghe tại loopback. Website Admin vẫn dùng địa chỉ loopback theo hướng dẫn demo.

```powershell
$lanIp = '192.168.1.25'
$mockPort = 5072
$lanPort = 5240
$env:DEV_API_TARGET = "http://127.0.0.1:$mockPort"
Invoke-RestMethod "$env:DEV_API_TARGET/api/health"
npm.cmd run dev --workspace frontend/admin-web -- --host $lanIp --port $lanPort --strictPort
```

4. Trên trình duyệt điện thoại, mở `http://192.168.1.25:5240/api/health` với đúng IP của PC. Phản hồi HTTP 200 có `data.status` là `ok`. Đây là phép thử kết nối mạng. Phiên đăng nhập và nghiệp vụ được kiểm sau khi cài APK.

Nếu PC thành công nhưng điện thoại không truy cập được, kiểm tra IP, cổng, tính năng cách ly của Wi-Fi và hồ sơ mạng Windows. Nếu Windows Firewall đang chặn, trên mạng Private có thể thêm quy tắc bằng PowerShell chạy với quyền quản trị. Đổi hai địa chỉ mẫu sang IP thực của PC và điện thoại. Quy tắc chỉ mở cổng thử từ điện thoại đó.

```powershell
New-NetFirewallRule -Name 'NepMockAndroid5240' -DisplayName 'Nep Mock Android LAN 5240' `
  -Direction Inbound -Action Allow -Protocol TCP -LocalPort 5240 `
  -LocalAddress '192.168.1.25' -RemoteAddress '192.168.1.44' -Profile Private
```

Sau phiên thử, dừng Vite LAN bằng `Ctrl+C`. Nếu đã thêm quy tắc trên, gỡ đúng quy tắc `NepMockAndroid5240` bằng `Remove-NetFirewallRule -Name 'NepMockAndroid5240'`.

## 2. Build và cài APK theo địa chỉ LAN

Trong PowerShell mới tại thư mục gốc, thay địa chỉ mẫu bằng URL LAN đã kiểm tra. `API_BASE_URL` được gắn khi build. Dùng cổng LAN riêng giúp hai APK thử trên điện thoại và APK minh chứng cho giả lập nằm ở hai thư mục khác nhau.

```powershell
$lanApi = 'http://192.168.1.25:5240/api/v1'
$outputApk = Join-Path (Get-Location) '.cache/android-lan-apk'
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-mobile-apk.ps1 `
  -ApiBaseUrl $lanApi -OutputRoot $outputApk -GradleHeapGiB 2
```

Script tạo `flutter_khach-debug.apk` và `flutter_ho-debug.apk`. Có thể chạy với `-App flutter_khach` hoặc `-App flutter_ho` để build riêng. Nếu IP của PC đổi, cập nhật cổng chuyển tiếp và build lại theo IP mới. HTTP qua LAN dùng bản debug và dữ liệu thử.

Bật **USB debugging** trên điện thoại, cắm USB và chấp nhận xác nhận thiết bị trên màn hình. Khi `adb devices -l` hiện trạng thái `device`, cài APK từ thư mục vừa build. Nếu `adb` chưa nằm trong `PATH`, chạy tệp `platform-tools\adb.exe` trong Android SDK. Khi có nhiều thiết bị, chọn một thiết bị bằng `adb -s SERIAL`.

```powershell
adb devices -l
adb install -r .cache/android-lan-apk/flutter_khach-debug.apk
adb install -r .cache/android-lan-apk/flutter_ho-debug.apk
```

Nếu báo khác chữ ký với một bản đang cài, ưu tiên điện thoại thử khác hoặc dùng đúng khóa debug đã ký bản đang có. Nếu hiện `unauthorized`, mở khóa điện thoại và xác nhận USB debugging.

## 3. Kiểm thử và ghi nhận theo vai

| Bước | Đối chiếu thực tế trên thiết bị |
|---|---|
| 1. Khởi động và phân vai | Mở riêng hai app. Kiểm tra khách vãng lai đọc danh mục công khai, đăng nhập khách vào khu khách, đăng nhập hộ vào khu quản lý. Thoát và mở lại để kiểm phiên. |
| 2. Đặt và thanh toán Mock | Khách tạo đơn. Hộ nhận cùng mã đơn và xác nhận. Admin ghi khoản trả trước và phần còn lại Mock. Khách và hộ đối chiếu trạng thái, số tiền, thời hạn, khả năng cập nhật khi chuyển qua lại giữa hai app. |
| 3. Check-in và phụ phí | Kiểm mã khách đến, ghi kết quả một hạng mục, gửi đề xuất phụ phí, thử từ chối và thử chấp thuận. Admin ghi đủ phần chênh Mock. Kiểm check-in và kết quả cũ vẫn còn, khoản mới vào quyết toán. |
| 4. Quyết toán, hủy và hoàn | Hai vai xác nhận phục vụ, Admin chốt và đối soát Mock. Kiểm một đơn đã giải ngân và một đơn đã hoàn đủ nhưng còn chốt sổ. Mở chứng từ, tải CSV và đối chiếu mã, số tiền cùng mốc giờ. |
| 5. Hộ và Admin | Hộ mở ba chế độ báo cáo, xem bảng kê giải ngân, thời hạn, khoản bù trừ nếu có. Admin đối chiếu từ Dashboard và hàng đợi. |
| 6. Tình huống thiết bị | Thử đổi Wi-Fi rồi nối lại, khóa và mở màn hình, chuyển nền, mở CSV và thử màn hình hẹp. Ghi hành vi thực tế và mã hỗ trợ khi có lỗi. |

Ghi riêng kết quả mỗi bước là `PASS`, `FAIL` hoặc `NOT RUN`, kèm model máy, phiên bản Android, mã commit dùng build, URL API, mã đơn, giờ Việt Nam và ảnh nếu cần. Kết quả build, xác minh chữ ký, cài đặt và chạy luồng là bốn mốc riêng.
