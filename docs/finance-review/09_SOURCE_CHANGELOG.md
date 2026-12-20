# Nhánh, thay đổi mã nguồn và cấu hình

## Thay đổi Giai đoạn 07

Thêm migration 015–016 và các module `reporting`, `report-repository`, `documents`, `vouchers`, `voucher-repository`. Mở rộng fulfillment, outbound, hồ sơ chứng từ, các màn Flutter của khách và hộ, và React Admin. Kiểm chứng schema, báo cáo và voucher trong bộ MySQL. [Báo cáo giai đoạn](15_STAGE_07.md) · [Bằng chứng Git](evidence/stage07/git-files.txt)

| Thuộc tính | Giá trị khi bắt đầu rà soát |
|---|---|
| Branch | `01-nen-tang-co-so-du-lieu-bao-mat` |
| HEAD | `19a8423963d07e75cf3ef7c7e5ed20945fa2521d` |
| Working tree | Có nhiều thay đổi có sẵn từ các công việc ngoài tài chính, gồm file đã sửa và chưa theo dõi. Báo cáo lấy working tree làm nguồn chính, không quy tất cả thay đổi về phân hệ này. |
| Tệp tracked bị xóa | Không ghi nhận theo `git ls-files -d` và snapshot `git status --short`. |
| Thay đổi do rà soát | Hồ sơ báo cáo và minh chứng dưới `docs/finance-review/`. Script thu minh chứng, output build và cache kiểm thử để riêng trong `.cache/`. |

[Git status trước rà soát](evidence/git-status.txt). HEAD chỉ cho biết commit gốc của working tree; 008 và tệp demo chưa nằm trong commit đó.

### Tệp tạo mới liên quan trực tiếp đến lát cắt tài chính

| Tệp | Lý do |
|---|---|
| [backend/FINANCE.md](../../backend/FINANCE.md) | Mô tả phạm vi thực tế và cách thử cô lập. |
| [backend/migrations/008_booking_demo_payments.sql](../../backend/migrations/008_booking_demo_payments.sql) | Tạo hai bảng, 3 FK và constraint cho mã tham chiếu/idempotency, không thêm/sửa cột bảng cũ. |
| [backend/src/bookings/demo-payment.js](../../backend/src/bookings/demo-payment.js) | Cấu hình demo, định mức thanh toán trước, deadline, phân bổ giao dịch đến và kiểm đọc dưới lock. |

### Tệp đã sửa trong lát cắt, hoặc chứa thực thể được tái sử dụng

| Tệp | Thay đổi liên quan |
|---|---|
| [bookings/service.js](../../backend/src/bookings/service.js) | Snapshot demo khi giữ, đồng ý → tạo khoản trước, lệnh Admin mock, quyền xét hoàn thành, loại trừ nhập sổ hộ. Giữ xử lý booking cũ cho đơn không có demo policy. |
| [bookings/repository.js](../../backend/src/bookings/repository.js), [schemas.js](../../backend/src/bookings/schemas.js) | Bổ sung query và validate số tiền/idempotency của giao dịch mô phỏng. |
| [bookings/router.js](../../backend/src/bookings/router.js), [openapi.js](../../backend/src/bookings/openapi.js) | Route Admin và `payment` tùy chọn trong DTO chi tiết. |
| [customers/proposals.js](../../backend/src/customers/proposals.js) | Chặn giao dịch đổi lịch trên đơn demo để số tiền intent không lệch tổng hiện hành. |
| [test/support/mysql.js](../../backend/test/support/mysql.js), [ui-server.js](../../backend/test/support/ui-server.js) | Nạp 008 vào schema survey test, bật demo theo cấu hình trên server kiểm thử và chạy expiry. |
| [test/migrations.test.js](../../backend/test/migrations.test.js), [integration/bookings.test.js](../../backend/test/integration/bookings.test.js) | Danh sách migration, constraints, verify role và giao dịch gửi lặp, thiếu/thừa/muộn, sau hủy. |
| [Flutter bookings.dart](../../frontend/mobile-app/tourism_ui/lib/src/live/bookings.dart) | Chi tiết hiển thị nhãn demo, nhu cầu trả trước/balance, sử dụng nút hộ đồng ý và ẩn sổ cũ khi có payment demo. |
| [React Bookings.jsx](../../frontend/admin-web/src/Bookings.jsx) | Bảng demo theo intent, nhập số tiền giả lập, lưu key khi thử lại, lịch sử và sổ hộ độc lập. |
| [build-mobile-web.ps1](../../scripts/build-mobile-web.ps1) | Cho chọn thư mục output riêng và API demo, phục vụ được cả hai Flutter web. |
| [households/workspace.js](../../backend/src/households/workspace.js), [006](../../backend/migrations/006_household_workspace.sql), [host_business.dart](../../frontend/mobile-app/tourism_ui/lib/src/live/host_business.dart) | Nền có sẵn trong working tree, cung cấp thu chi và agenda hộ. Không quy là viết mới trong tính năng SePay. |

Không có thay đổi dependency riêng cho thanh toán demo. Diff working tree tổng thể có React thêm `@radix-ui/react-dialog`, `@radix-ui/react-slot`, `class-variance-authority` và root thêm `build:mobile`; đây là các thay đổi UI/build có sẵn trong repo, không dùng để xác thực thanh toán. `mysql2`, Zod, React, Flutter và GSAP được tái sử dụng. Không phát hiện package Prisma, SDK SePay hay thư viện bắt buộc cho webhook trong lát cắt.

### Tên cấu hình và mục đích

| Tên | Mục đích |
|---|---|
| `BOOKING_PAYMENT_MODE` | Bật chế độ thanh toán demo trong harness kiểm thử. |
| `BOOKING_DEMO_ADVANCE_PERCENT` | Tỷ lệ phần trăm trả trước khi tạo policy cho đơn demo mới. |
| `BOOKING_DEMO_PAYMENT_MINUTES` | Số phút trả trước tối đa sau khi hộ đồng ý. |
| `NODE_ENV` | Điều kiện khởi động harness và cổng demo. Biến có sẵn. |
| `UI_TEST_API_PORT`, `UI_TEST_ADMIN_PORT`, `UI_TEST_MOBILE_ROOT` | Địa chỉ phục vụ và thư mục Flutter của harness. Biến có sẵn cho setup test. |
| `DEV_API_TARGET` | Đích proxy React dev; giữ riêng địa chỉ cổng chính và cổng demo. Biến có sẵn. |
| `API_BASE_URL` | Dart define trong lúc build app, không phải khóa thanh toán. |

Các API cũ bị tác động ở phần mở rộng hợp đồng chi tiết và xử lý đơn có đánh dấu demo. `quote`/giữ chỗ, sổ thu hoàn của đơn thường và quy trình đề xuất ngoài demo có ca hồi quy. Nhánh `PENDING` của demo và `allowedActions` khác đơn thường theo quyết định đã nêu. [Quyết định nghiệp vụ](10_POLICY_DECISIONS.md).
