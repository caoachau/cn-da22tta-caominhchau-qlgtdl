# Làm mới dữ liệu trình diễn Nếp. tháng 12/2026

[Kết quả triển khai và nghiệm thu](NEP27_ACCEPTANCE.md)

Ba giao diện chính là `5005/mobile/`, `5177/` và `5173/`. API chung chạy tại cổng 5000 và dùng MySQL loopback cổng 3307, schema `community-tourism-db`. Schema trình diễn trước đây thuộc MySQL kiểm thử cổng 33307. Cổng 33307 được dùng để phục hồi thử bản sao và chạy kiểm thử.

## Các bước kiểm tra và áp dụng

Chạy trong PowerShell từ thư mục gốc. Dừng các lượt kiểm thử thay đổi đơn trong khi sao lưu. Script sao lưu hiện có dùng MySQL 8.4 và cần MySQL kiểm thử ở cổng 33307 để đối chiếu bản phục hồi.

```powershell
node backend/scripts/backup-before-showcase.mjs
Set-Location backend
$backupPath = '../database-backups/<thư mục sao lưu vừa tạo>'
$options = @('--env-file-if-exists=.env','--env-file=../.cache/sepay-production/production.env')
node @options scripts/refresh-main-demo.mjs --plan
node @options scripts/refresh-main-demo.mjs --rehearse $backupPath
node @options scripts/nep-refresh-menu-photos.mjs --rehearsal --apply
node @options scripts/nep-refresh-quarantine.mjs --rehearsal --apply
node @options scripts/verify-main-demo.mjs --rehearsal
node @options scripts/refresh-main-demo.mjs --apply $backupPath
node @options scripts/nep-refresh-menu-photos.mjs --apply
node @options scripts/nep-refresh-quarantine.mjs --apply
node @options scripts/verify-main-demo.mjs
```

`--plan` đọc thống kê, đối chiếu các đối tượng thử đã nhận diện bằng ID và tiêu đề, và ghi kế hoạch vào `.cache/data-refresh-nep27/plan.json`. Giai đoạn thử tạo schema riêng từ bản sao lưu. Giai đoạn áp dụng kiểm tra mã băm bản sao, phiên bản script và toàn bộ hàng thuộc các bảng cần bảo toàn trước khi ghi. Nếu giao dịch hoặc đơn thật phát sinh sau khi sao lưu, tạo bản sao mới rồi chạy lại từ giai đoạn thử. Script ảnh món đối chiếu ảnh và nguồn trước khi đưa vào bộ sưu tập đã công khai. Script ẩn hồ sơ kiểm tra lại phiên bản ảnh, số đơn và giao dịch, rồi chỉ thay đổi trạng thái hiển thị.

Người chạy nên đọc `coverage-rehearsal.json` trước khi áp dụng. Mỗi dòng lỗi nêu mã hạng mục, ngày và lý do. Các ngày đã qua được đếm riêng. Phép kiểm tra gọi chính thuật toán báo giá và khóa khả dụng của Backend, sau đó hoàn tác giao dịch đọc. Phòng được thử thêm các kỳ nghỉ ghép đêm xuyên tháng, bao gồm đêm 28/02 trả phòng ngày 01/03.

## Tài khoản và thao tác trình diễn

Tài khoản Khách và Hộ tạo riêng nằm trong `.cache/data-refresh-nep27/accounts.json`. Ví dụ có `g1@nep-refresh.example.invalid` và `h01@nep-refresh.example.invalid`. Mật khẩu sinh riêng cho mỗi tài khoản. Tài khoản Admin hiện hữu tiếp tục dùng cho trang quản trị. Hồ sơ minh họa có ghi chú ngay trong mô tả, không khẳng định ảnh hoặc địa chỉ là cơ sở thật.

Sau khi kiểm tra lịch ở cổng chính, có thể tạo thêm đơn đã xác nhận, yêu cầu lịch riêng và hội thoại trên tài khoản trình diễn.

```powershell
node @options scripts/nep-refresh-operations.mjs --apply-demo-orders
node @options scripts/verify-main-demo.mjs
node scripts/capture-nep-refresh.mjs
```

Khách dùng **Thanh toán với hộ** cho đơn qua Nếp. Đơn do hộ tự ghi mang ghi chú trình diễn và chưa thu tiền. Trình diễn quy trình tài chính Mock bằng harness kiểm thử cô lập. Giao diện chính vẫn kết nối chế độ thanh toán đã cấu hình, vì vậy cần tránh chọn chuyển tiền ngân hàng khi diễn tập.

## Chạy lại và khôi phục

Mã hộ, phòng, dịch vụ, sản phẩm, mã nhận dạng tài khoản và các lượt mẫu có khóa ổn định. Chạy lại không tạo thêm bản sao cùng khóa. Script giữ nguyên các chỉnh sửa của hộ và các đơn đã được tạo. Nếu phát sinh thay đổi trong dữ liệu gốc sau một lần diễn tập, tạo bản sao lưu mới trước khi áp dụng lại. Quản trị viên có thể đóng lịch hoặc ẩn nội dung trình diễn bằng thao tác nghiệp vụ thông thường. Việc khôi phục nguyên trạng toàn bộ bằng dump chỉ dùng trên schema cô lập hoặc khi có kế hoạch bảo trì và đối chiếu riêng các phát sinh mới trên database chính.

## Minh chứng

- `database-backups/before-showcase-*/verification.json` ghi mã băm bản sao và kết quả phục hồi thử.
- `.cache/data-refresh-nep27/applied.json` ghi số lượng trước và sau, lý do ẩn và mã băm các nhóm dữ liệu được bảo toàn.
- `.cache/data-refresh-nep27/coverage-main.json` ghi ma trận khả dụng của từng hạng mục qua 62 ngày.
- `.cache/data-refresh-nep27/media-attribution.json` ghi tác giả, giấy phép, nguồn và mã băm ảnh WebP. Bản gốc vẫn nằm trong kho ảnh có nguồn của dự án.
- `.cache/data-refresh-nep27/ui.json` và thư mục `screens/` ghi kết quả trên ba cổng chính. Có thể truyền `NEP_REFRESH_ADMIN_EMAIL` và `NEP_REFRESH_ADMIN_PASSWORD` từ phiên làm việc được cấp quyền để chụp nội dung Admin.
