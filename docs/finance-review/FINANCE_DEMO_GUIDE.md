# Chạy demo tài chính Nếp. trên Windows

Yêu cầu Node.js của dự án, Docker Desktop và Flutter. Mở PowerShell ở thư mục gốc. Máy chủ demo tạo schema thử riêng và dữ liệu mới khi khởi động, giữ nguyên môi trường chính. Xác nhận `backend/.env.test` trỏ đến Docker thử trên localhost trước khi chạy.

## Mở ba giao diện

Chuẩn bị MySQL và build hai app Flutter Web.

```powershell
npm.cmd install
npm.cmd run test:db:up --workspace backend
.\scripts\build-mobile-web.ps1 -ApiBaseUrl 'http://127.0.0.1:5072/api/v1' -OutputRoot '.cache/finance-07-final-mobile'
```

Giữ cửa sổ PowerShell này mở để chạy API và Flutter khách.

```powershell
$env:NODE_ENV='test'
$env:NEP_TEST_PAYMENT_PROVIDER='mock'
$env:NEP_TEST_COOPERATION='1'
$env:NEP_TEST_FULFILLMENT='1'
$env:NEP_TEST_OUTBOUND='1'
$env:NEP_TEST_PLATFORM_RESERVE_VND='1000000'
$env:UI_TEST_API_PORT='5072'
$env:UI_TEST_ADMIN_PORT='5233'
$env:UI_TEST_HOST_PORT='5234'
$env:UI_TEST_MOBILE_ROOT='.cache/finance-07-final-mobile/flutter_khach'
node --env-file-if-exists=backend/.env.test backend/test/support/ui-server.js
```

Mở PowerShell thứ hai chạy React Admin.

```powershell
$env:DEV_API_TARGET='http://127.0.0.1:5072'
npm.cmd run dev --workspace frontend/admin-web -- --host 127.0.0.1 --port 5233 --strictPort
```

Mở PowerShell thứ ba chạy Flutter hộ.

```powershell
.\node_modules\.bin\vite.cmd preview --host 127.0.0.1 --port 5234 --strictPort --outDir .cache/finance-07-final-mobile/flutter_ho
```

| Vai trò | Địa chỉ |
|---|---|
| Khách | [Flutter khách](http://127.0.0.1:5072/mobile/) |
| Hộ | [Flutter hộ](http://127.0.0.1:5234/) |
| Admin | [React Admin](http://127.0.0.1:5233/) |
| Swagger | [OpenAPI JSON](http://127.0.0.1:5072/api/openapi.json) |

Tài khoản Admin thử được tạo trong `backend/test/support/ui-server.js`. Khách và hộ đăng ký bằng hai email thử khác nhau. Dùng cửa sổ trình duyệt hoặc hồ sơ riêng cho các vai để tiện đối chiếu. Các số tài khoản và mã chuyển khoản đều thuộc kịch bản mô phỏng.

## Từ mở hộ tới giải ngân

1. Hộ mở hồ sơ, gửi xét duyệt. Admin duyệt từ màn xét duyệt hộ dân. Hộ chấp thuận điều khoản tại **Quản lý → Hợp tác và gia hạn**, nhập tài khoản nhận thử. Admin xác minh tài khoản.
2. Hộ tạo hóa đơn kỳ dùng. Admin trong **Tài chính** ghi thanh toán phí kỳ Mock. Hộ kiểm tra kỳ được kích hoạt, tạo dịch vụ hoặc phòng và gửi nội dung cần duyệt. Khung giờ và sức chứa do hộ mở bán sau khi nội dung đủ điều kiện.
3. Khách chọn hạng mục, khung giờ, số khách, dùng mã giảm nếu có, gửi yêu cầu đặt chỗ. Hộ xác nhận đơn. Admin ghi tiền trả trước và phần còn lại với đúng mã của từng nghĩa vụ. Khách kiểm số tiền, hạn và sao chép mã trong chi tiết.
4. Đến giờ cung cấp, khách mở mã xác thực, hộ xác thực khách đến. Hộ ghi kết quả từng hạng mục. Sau giờ kết thúc, hộ và khách xác nhận hoàn thành. Các ca phải đến đúng mốc giờ hoặc dùng bộ kiểm thử tự đặt đồng hồ; demo thủ công có thể đặt lịch gần hiện tại phù hợp hạn giữ chỗ.
5. Admin mở chi tiết đơn, quyết toán, tạo lệnh giải ngân, nhận xử lý, ghi giao dịch mô phỏng và đối soát. Hộ xem **Quản lý → Tài chính và giải ngân** và đối chiếu mã lệnh.
6. Trường hợp khách chuyển thừa, Admin kiểm khoản chưa phân bổ và ghi nghĩa vụ hoàn. Khách gửi tài khoản thử trong chi tiết đơn. Admin xác minh, dành tiền và thực hiện hoàn Mock. Khách theo dõi đến khi đối soát hoàn tất rồi tải CSV.
7. Admin mở **Tổng quan tài chính** trên Sidebar và lọc theo đúng kỳ và nguồn Mock. Dùng các mục **Giao dịch tiền vào**, **Quyết toán**, **Hoàn tiền**, **Giải ngân**, **Công nợ** và **Đối soát** để đối chiếu từng khoản. Mục **Báo cáo và chứng từ → Số liệu từng ngày** có nút tải trang đang xem và tải toàn bộ theo bộ lọc.

Trước giờ phục vụ, hộ có thể mở đơn đã trả đủ và chọn **Đề xuất điều chỉnh đơn**, sau đó thêm hoặc đổi hạng mục và gửi phương án đã báo giá. Khách xem trong **Yêu cầu** và quyết định. Khi có tiền chênh lệch, mã thanh toán xuất hiện trong chi tiết đơn. Cam kết mới chỉ có hiệu lực sau khi thanh toán đủ khoản chênh.

Sau check-in, hộ vào **Chi tiết đặt chỗ → Bổ sung dịch vụ đang phục vụ**. Chọn dịch vụ và khung giờ có chỗ, nhập số người, kiểm giá và gửi phương án. Khách mở **Chuyến đi → Cần xử lý**, xem phương án rồi đồng ý hoặc từ chối. Khoản bổ sung chỉ vào cam kết và quyết toán sau khi khách trả đủ. Hộ xem ba chế độ nguồn tiền tại **Quản lý → Báo cáo và chi phí**.

`NEP_TEST_DAILY_PAYOUT=1` bật gom lệnh giải ngân trong server thử kể từ 09:00 giờ Việt Nam. Có thể để trống khi muốn kiểm thao tác lập lệnh trực tiếp trong buổi demo.

## Đọc minh chứng

[Chốt bàn giao](FINAL_FINANCE_HANDOVER.md) · [Thử APK Android bằng LAN](ANDROID_LAN_TEST_GUIDE.md) · [Đợt chỉnh sửa cuối](16_FINAL_FIXES.md) · [Chứng từ khách](evidence/final-fixes-2026-12-15/chung-tu-khach.csv) · [Báo cáo Admin](evidence/final-fixes-2026-12-15/bao-cao-admin.csv) · [Ma trận kiểm thử Phase 07](FINAL_FINANCE_TEST_MATRIX.md)
