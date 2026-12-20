# Ứng dụng Flutter khách và hộ dân

Quản lý lịch đã có tại **Quản lý hoạt động → Lịch và sức chứa**: khung giờ, giá theo lịch, tài nguyên, sức chứa, lịch chặn và gỡ chặn. Khách có thể kiểm tra lịch trống trên trang chi tiết phòng/dịch vụ. Kết quả chưa giữ chỗ; API và quy tắc được mô tả tại [CALENDAR.md](../../backend/CALENDAR.md).

Hai app dùng chung `tourism_ui`, mặc định kết nối API Express:

Hồ sơ hộ dân và chi tiết phòng/dịch vụ có quản lý ảnh (JPEG/PNG/WebP, tối đa 8 MiB, 12 ảnh), đổi thứ tự/chọn bìa/gỡ ảnh ở bản nháp, cùng xóa mềm và khôi phục. Khách xem ảnh của phiên bản đã duyệt. Xem [cấu hình storage và API](../../backend/CONTENT.md).

- `flutter_khach` mở thẳng Khám phá cho khách vãng lai. Sau khi đăng nhập, vai trò tài khoản xác định giao diện.
- `flutter_ho`: mở không gian hộ dân; vẫn sử dụng chức năng khách bằng cùng tài khoản.
- `tourism_ui`: HTTP, quản lý phiên, màn hình và tài nguyên thiết kế dùng chung.

## Bổ sung phía khách ngày 01/11/2026

Năm tab hiện tại là **Khám phá – Đã lưu – Chuyến đi – Tin nhắn – Cá nhân**. Khách mở giỏ và thông báo trên header Khám phá, theo dõi lịch riêng và đổi lịch trong **Chuyến đi → Yêu cầu**, và xem phản ánh đã gửi trong **Cá nhân**. Đã có trang hộ/tìm tên khác, ảnh thật hoặc trạng thái chưa có ảnh, liên kết vào đúng nội dung công khai, gọi/Zalo/chỉ đường từ dữ liệu thật, lưu tham chiếu trên thiết bị và dự toán trước chọn lịch. Dự toán chưa giữ chỗ, hỗ trợ nhiều hộ và sao chép bản tóm tắt. Mỗi booking thuộc một hộ.

## Giao diện Nếp dành cho khách

Màn hình Khám phá hiển thị tìm kiếm ngay khi mở, sau đó là hoạt động liên quan, banner, danh mục nhanh và nội dung công khai. Trên điện thoại, thẻ dịch vụ có tối đa hai cột ở các cỡ phổ biến. Trên iPad và web rộng, trang mở rộng đến 1080 px và tăng số cột theo không gian. Các tab giữ vị trí cuộn, lựa chọn bộ lọc và nội dung đã mở. Thanh dưới xuất hiện trên màn hình chính. Màn hình chi tiết và biểu mẫu dùng tiêu đề và nút quay lại riêng.

| Màn hình | Dữ liệu và hành động |
|---|---|
| Khám phá | `GET /public/{households,places,rooms,services,products,articles}` tìm nội dung đã công khai. `GET /public/home-banners` lấy banner đang trong thời gian hiển thị. |
| Hoạt động và Chuyến đi | `GET /bookings` trả trạng thái và thông tin đơn. `GET /schedule-requests` lấy các yêu cầu và hạn phản hồi nếu có phương án. Các thao tác xác nhận phương án, đổi lịch, hủy và đánh giá nằm ở trang chi tiết. |
| Giỏ đặt chỗ | `POST /bookings/quote` kiểm tra lại giá, lịch và sức chứa. Chỉ `POST /bookings` sau khi khách gửi yêu cầu mới giữ chỗ. Giỏ có thể chứa lựa chọn của nhiều hộ, mỗi lần gửi tạo đơn riêng cho hộ đó. |
| Đã lưu | Thiết bị lưu tham chiếu nội dung công khai. `POST /public/estimates` trả dự toán và những khoản cần kiểm tra thêm. |
| Tin nhắn | `/chat/threads` quản lý cuộc trò chuyện riêng của khách và hộ theo ngữ cảnh. Badge chỉ đếm tin chưa đọc của tài khoản hiện tại. |
| Thông báo | `GET /notifications` lọc theo loại và trạng thái đọc. `POST /notifications/read-all` chỉ đánh dấu các thông báo của người đang đăng nhập. |

**Admin → Banner Khám phá** quản lý ảnh theo URL HTTPS, liên kết đến danh mục trong app, thứ tự, thời gian hiển thị theo giờ Việt Nam và xem trước. **Admin → Bài viết địa phương** duyệt nội dung hộ gửi trước khi khách đọc. Triển khai phần banner cùng [migration 007](../../backend/migrations/007_customer_home.sql).

Khu vực Bản đồ hiện dẫn tới danh sách điểm và mở ứng dụng chỉ đường. Đặc sản có trang công khai, lưu, chia sẻ và nhắn hỏi hộ. Mua hàng, theo dõi giao nhận, định vị tự động, nhật ký, xác nhận bằng QR và lịch trình mẫu cần thêm nghiệp vụ.

## Trao đổi, đổi lịch và phản ánh

Khách hỏi dịch vụ/lịch riêng, nhận/chấp nhận/từ chối phương án, đề nghị đổi ngày/giờ, phản ánh trước hoặc sau chuyến đi. Hộ vào **Yêu cầu của khách** để trả lời, từ chối nhu cầu hoặc lập phương án; khách chỉ có cam kết mới sau khi chấp nhận đúng phiên bản. Lịch cũ giữ nguyên khi đang chờ đổi; hủy vẫn chờ hộ xác nhận. React Admin có mục **Phản ánh**, không giao dịch thay hộ.

Trong Chuyến đi/Yêu cầu, nút **Kiểm tra thao tác chưa rõ kết quả** tra cứu mã lệnh sau khi đóng app/mất phản hồi, theo đúng tài khoản và API. Không lưu nội dung form hoặc token vào nhật ký; không tự gửi lại lệnh khi kết quả UNKNOWN. Chưa khôi phục biểu mẫu chưa gửi. Danh sách Đã lưu là các tham chiếu công khai dùng chung trên thiết bị, chưa đồng bộ tài khoản.

Để chia sẻ từ app mobile, thêm `--dart-define=PUBLIC_APP_URL=https://<ten-mien-web-app>/` khi chạy/build. Flutter web mặc định dùng địa chỉ trang hiện tại. URL dùng hash route nên máy chủ chỉ cần phục vụ app ở đường dẫn gốc; người nhận không phải đăng nhập để mở nội dung công khai.

Chi tiết API, hạn giữ chỗ, phạm vi đổi lịch và các phần còn lại: [CUSTOMERS.md](../../backend/CUSTOMERS.md).

## Chạy với backend

Từ thư mục gốc, chạy lệnh sau sau khi thay đổi mã Flutter để cập nhật hai thư mục web mà Vite preview phục vụ.

```powershell
cd 'F:\1. Đang lam\CN- QLDL'
npm.cmd run build:mobile
```

Lệnh build hộ với đường dẫn gốc `/`, khách với `/mobile/`, cùng API `http://127.0.0.1:5000/api/v1`. Sau khi build hoàn tất, mở bốn terminal tại thư mục gốc và chạy lần lượt các tiến trình.

```powershell
# Backend
npm.cmd run start --workspace backend

# React Admin
npm.cmd run dev --workspace frontend/admin-web -- --host 127.0.0.1 --port 5173 --strictPort

# Ho dan
.\node_modules\.bin\vite.cmd preview --host 127.0.0.1 --port 5177 --strictPort --outDir frontend/mobile-app/flutter_ho/build/web

# Khach
.\node_modules\.bin\vite.cmd preview --host 127.0.0.1 --port 5005 --strictPort --base /mobile/ --outDir frontend/mobile-app/flutter_khach/build/web
```

Mở Admin tại `http://127.0.0.1:5173/`, hộ tại `http://127.0.0.1:5177/` và khách tại `http://127.0.0.1:5005/mobile/`. Các tiến trình preview phục vụ kết quả build đã có. Cần chạy lại `build:mobile` sau khi cập nhật mã Flutter. Backend cần migration đầy đủ và `CORS_ORIGIN` chứa các địa chỉ giao diện trên.

Bản demo cô lập tại cổng 5009 có cơ sở dữ liệu riêng. Dữ liệu của bản demo đó xuất hiện khi dùng API cổng 5009. Các lệnh ở trên dùng dữ liệu của backend cổng 5000.

Từ repo: `npm run dev:backend`. Cấu hình backend theo `backend/.env.example`; Flutter chỉ nhận URL API, không nhận thông tin MySQL.

Trong thư mục app tương ứng:

```powershell
& 'F:\dev\flutter\bin\flutter.bat' pub get
& 'F:\dev\flutter\bin\flutter.bat' run --dart-define=API_BASE_URL=http://10.0.2.2:5000/api/v1
```

`10.0.2.2` dùng cho Android Emulator. Điện thoại thật dùng IP LAN máy chạy backend, cùng mạng. HTTP chỉ dùng bản debug; bản phát hành cấu hình URL HTTPS của backend đã triển khai. Đổi URL cần chạy/build lại.

Xem web:

```powershell
& 'F:\dev\flutter\bin\flutter.bat' run -d chrome --web-hostname=localhost --web-port=5174 --dart-define=API_BASE_URL=http://localhost:5000/api/v1
```

Thêm `http://localhost:5174` vào `CORS_ORIGIN` của backend rồi khởi động lại (nhiều origin phân cách bằng dấu phẩy). Không truyền `API_BASE_URL`: web mặc định localhost:5000, Android mặc định 10.0.2.2:5000.

Để thử tốc độ tải bản web, build release trong thư mục từng app rồi phục vụ tĩnh thư mục `build/web`.

```powershell
flutter build web --wasm --pwa-strategy=none --no-web-resources-cdn --dart-define=API_BASE_URL=http://127.0.0.1:5000/api/v1
```

Nếu phục vụ app khách tại `/mobile/`, thêm `--base-href=/mobile/`. Dùng URL API HTTPS khi triển khai lên máy chủ.

## Chức năng đã nối API

- Khách vãng lai: tìm kiếm, lọc, phân trang điểm phục vụ/phòng/dịch vụ; xem chi tiết, giá, phương thức bán và sao chép số liên hệ.
- Tài khoản: đăng ký CUSTOMER, đăng nhập, user hiện hành, tự làm mới phiên, đăng xuất. Mở hộ ở bước riêng, không tự cấp HOUSEHOLD/ADMIN.
- Hồ sơ hộ dân: mở hồ sơ, sửa nháp, gửi xét duyệt, xem lý do và lịch sử; tải lại quyền sau khi Admin duyệt.
- Quản lý điểm phục vụ, phòng theo đêm, dịch vụ: tạo/sửa nháp, gửi duyệt đúng revision/version, xem bản đang công khai và lịch sử, đổi giá, ẩn/tạm ngừng cung cấp.
- ServiceOffer: sáu cách tính giá, ghép/riêng, giới hạn người, đơn vị, điều kiện và phụ phí không cần tài nguyên riêng. Không đồng nhất số người với số đơn vị tính tiền.
- Đặt món: hộ chọn **Khách chọn theo thực đơn** hoặc **Hộ lên món cho cả nhóm** khi tạo cách đặt dịch vụ, gửi duyệt dịch vụ rồi mở khung giờ. Khách vào **Khám phá → Đặt món**, chọn giờ, số người, số phần nếu chọn theo thực đơn và ghi món cần tránh. Hộ xem thông tin này ở chi tiết đơn.
- Chọn danh mục từ API và điểm thuộc hộ. Token giá/cấu hình giúp phát hiện xung đột; cần tải lại khi dữ liệu thay đổi.

Admin web tại `frontend/admin-web`: duyệt hộ/điểm/phòng/dịch vụ, quản lý danh mục, khóa/mở tài khoản. Dùng tài khoản ADMIN được cấp nội bộ. Backend kiểm tra role, ownership và khóa tài khoản.

Lịch, tài nguyên và lịch chặn đã có API. Luồng đặt thật hỗ trợ giỏ nhiều phòng/dịch vụ cùng hộ, báo giá từ server, giữ chỗ/hết hạn, xác nhận/từ chối/hủy/hoàn thành, sổ thu/hoàn/điều chỉnh/đảo và review sau hoàn thành. Xem [BOOKINGS.md](../../backend/BOOKINGS.md). Các widget ReferenceBooking/ReferenceCheckout còn lại dành cho kiểm tra bản thiết kế cũ, không được gọi từ nút Chọn lịch của ứng dụng kết nối API.

## Đối chiếu 9 ảnh thiết kế

Các màn hình Stitch trước đây vẫn có trong chế độ xem thử. Bản khách kết nối API dùng bố cục thích ứng. Giao diện hộ dân trên web dùng khung tối đa 430 px.

| Trang | Đã hoạt động | Phần được ghi chú và hiện thông báo khi bấm |
| --- | --- | --- |
| Chào mừng | Khám phá, đăng nhập, đăng ký CUSTOMER | — |
| Trang chủ | Nội dung đã duyệt, giá, tìm kiếm hộ/tên khác, Đã lưu, Chuyến đi, Yêu cầu, thông báo | Chat trực tiếp |
| Tìm kiếm | Từ khóa, loại nội dung, bộ lọc API, phân trang | Xếp hạng phổ biến |
| Chi tiết | Ảnh thật, điều kiện, xác nhận thông tin, lưu/chia sẻ URL, dự toán, hỏi dịch vụ, đặt, review, liên hệ | Chat trực tiếp |
| Điểm và chỉ đường | Danh sách điểm công khai, mở chỉ đường ngoài từ tọa độ thật | Chưa có bản đồ tích hợp/định vị trong app |
| Chọn ngày | Phòng theo ngày, slot/offer theo lịch thật, số người/đơn vị/phụ phí | — |
| Giỏ / đặt chỗ | Nhiều hạng mục, báo giá và điều kiện từ server, giữ chỗ, thử lại an toàn | Chuyển tiền qua ví/thẻ và voucher ngoài MVP |
| Cá nhân | Tài khoản, chuyến đi, hủy đơn, review đơn hoàn thành, không gian hộ | Sửa hồ sơ cá nhân; số liệu tổng hợp thiếu hiển thị “—” |
| Tổng quan hộ | Hồ sơ/nội dung, lịch/sức chứa, đơn đặt, sổ tiền và review công khai | Biểu đồ thống kê tổng hợp và chat trực tiếp |

Gallery và thẻ nội dung chạy thật dùng ảnh đã duyệt; thiếu ảnh hiển thị “Chưa có ảnh thực tế”. Tài nguyên ảnh demo chỉ thuộc màn xem lại thiết kế cũ. Không dùng số lượt đặt, sao đánh giá, doanh thu hoặc lịch trống giả. Giá trị booking được server chốt, bao gồm cách tính theo giờ từ thời lượng slot. `MissingFeature` trong `lib/src/live/reference_widgets.dart` dành cho các phần ngoài phạm vi và màn xem thử cũ.

Android lưu refresh token bằng secure storage và tắt backup app; access token chỉ giữ trong bộ nhớ. Flutter web và Admin giữ phiên trong bộ nhớ, tải lại trang cần đăng nhập lại. Không lưu token trong localStorage, URL hoặc log. Mở lại app/chuyển tab tải user hiện hành.

## Kiểm tra và build

Danh mục tỉnh/thành phố và xã/phường/đặc khu dùng dữ liệu mở [Địa Chỉ Việt](https://diachiviet.com/du-lieu-mo/) theo giấy phép [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Ứng dụng lưu bản rút gọn tại `tourism_ui/assets/vietnam-addresses.json`, gồm tên và mã hành chính, với mốc văn bản cập nhật ghi trong chính dữ liệu.

Chạy `dart analyze` và `flutter test` trong `tourism_ui`, `flutter_khach`, `flutter_ho`. Nếu `flutter analyze` gặp lỗi LSP do đường dẫn Unicode trên Windows, dùng `dart analyze`.

Trong từng app: `flutter build apk --debug --dart-define=API_BASE_URL=http://10.0.2.2:5000/api/v1`. APK: `build/app/outputs/flutter-apk/app-debug.apk`; bản debug để thử backend local.

Kiểm thử trình duyệt với API/MySQL cục bộ: xem `backend/test/README.md`. Không chạy trên Aiven.

## Xem lại thiết kế demo

`flutter run --dart-define=DEMO_MODE=true` mở 10 màn Stitch cũ, dữ liệu minh họa trong bộ nhớ, không ghi MySQL. Nguồn thiết kế: `design-source.json`. Font Plus Jakarta Sans và Playfair Display kèm giấy phép OFL trong `tourism_ui/assets/fonts`. Không đưa API key Stitch vào mã nguồn.
