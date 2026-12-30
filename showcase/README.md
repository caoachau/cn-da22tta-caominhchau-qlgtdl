# Dữ liệu trình diễn Nếp.

Các ứng dụng chạy từ mã nguồn hiện tại. Bản trình diễn sử dụng MySQL cô lập tại `127.0.0.1:33307`, một schema theo ngày, một kho ảnh theo ngày và thanh toán Mock. Các hồ sơ, tên khách và liên hệ được viết cho buổi trình diễn. Ảnh là ảnh minh họa có nguồn ghi riêng.

| Vai trò | Trình diễn | Hệ thống đang sử dụng |
| --- | --- | --- |
| Khách | http://127.0.0.1:5191/ | http://127.0.0.1:5005/mobile/ |
| Hộ dân | http://127.0.0.1:5197/ | http://127.0.0.1:5177/ |
| Admin | http://127.0.0.1:5193/ | http://127.0.0.1:5173/ |
| API | http://127.0.0.1:5091/ | http://127.0.0.1:5000/ |

## Khởi động lại

Từ thư mục gốc dự án, dùng các cửa sổ PowerShell riêng. Mỗi phiên sử dụng đúng một tiến trình API trình diễn. Nếu MySQL thử nghiệm đang tắt, khởi động instance thử nghiệm tại cổng 33307 trước.

```powershell
node showcase/runtime.mjs serve
```

```powershell
node showcase/seed.mjs
node showcase/verify.mjs
```

```powershell
$env:DEV_API_TARGET = 'http://127.0.0.1:5091'
npm.cmd run dev --workspace frontend/admin-web -- --host 127.0.0.1 --port 5193 --strictPort
```

Nếu đã có Web debug, chạy lại lệnh preview tương ứng từ thư mục gốc. Chỉ biên dịch lại sau khi mã Flutter thay đổi hoặc bản Web debug đã được dọn. Dùng Flutter đã cài cho dự án.

```powershell
Push-Location frontend/mobile-app/flutter_khach
flutter build web --debug --no-pub --no-wasm-dry-run --dart-define=API_BASE_URL=http://127.0.0.1:5091/api/v1 --output ../../../.cache/nep-showcase/web-customer
Pop-Location
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 5191 --strictPort --outDir .cache/nep-showcase/web-customer
```

```powershell
Push-Location frontend/mobile-app/flutter_ho
flutter build web --debug --no-pub --no-wasm-dry-run --dart-define=API_BASE_URL=http://127.0.0.1:5091/api/v1 --output ../../../.cache/nep-showcase/web-host
Pop-Location
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 5197 --strictPort --outDir .cache/nep-showcase/web-host
```

## Ngày trình diễn và tài khoản

Vào ngày bảo vệ, dừng tiến trình `runtime.mjs` bằng Ctrl+C rồi khởi động và chạy seed với ngày hôm đó theo giờ Việt Nam. Có thể truyền cùng ngày `YYYY-MM-DD` vào sau `serve` và sau `seed.mjs` để mở lại một bộ dữ liệu cụ thể. Khi mở bộ dữ liệu của ngày khác, lịch và trạng thái thời gian trên giao diện vẫn so với đồng hồ thực tế.

Seed lưu checkpoint và có thể chạy lại sau lỗi. Các đơn giữ chỗ có thể hết hạn tự nhiên. Nếu muốn trình diễn đơn đang thanh toán, tạo một đơn mới trên ứng dụng trình diễn. Mỗi ngày có schema riêng và không xóa schema của ngày trước.

Thông tin đăng nhập nằm trong `.cache/nep-showcase/<ngày>/accounts.json`. Đăng xuất trước khi chuyển sang bộ dữ liệu của ngày mới. Chuyển về hệ thống đang sử dụng bằng các đường dẫn ở cột cuối, không cần thay `backend/.env`.

## Minh chứng

- `verification.json` liệt kê nội dung công khai và hạn chế về dữ liệu.
- `database-verification.json` đối chiếu đơn, lịch, nguồn thanh toán và kết quả giải ngân.
- `media-sources.json` ghi tác giả, giấy phép, nguồn và mã băm của ảnh đã dùng. Ảnh cục bộ nằm trong `attributed-assets/`.
- `screens/` và `ui-results.json` lưu ảnh thực tế và kết quả chụp trên ba ứng dụng. Chạy lại bằng `node showcase/capture.mjs` sau khi ba cổng sẵn sàng.
- `database-backups/before-showcase-*/verification.json` lưu kết quả thử khôi phục database chính và đối chiếu kho ảnh.

## Kịch bản trình diễn

1. Đăng nhập khách Nguyễn Minh Anh. Từ Khám phá, mở nhà vườn Cô Sáu, xem điểm đón, thực đơn, lịch và Chuyến đi.
2. Đăng nhập hộ Nhà vườn Cô Sáu. Mở Hôm nay, Lịch khách, Đơn khách và Sổ tiền. Phân biệt đơn Qua Nếp với đơn Hộ tự ghi.
3. Mở Admin và xem đơn, giao dịch tiền vào, quyết toán, giải ngân và hoàn tiền. Nhà vườn Cô Sáu có khoản đã quyết toán. Bếp quê Út Hương có khoản giải ngân Mock hoàn tất.
4. Mở Đặc sản trên ứng dụng khách. Các sản phẩm dùng giá tham khảo hoặc hỏi hộ, nên liên hệ với hộ để thỏa thuận.
