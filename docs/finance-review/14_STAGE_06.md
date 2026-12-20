# Nếp — Giai đoạn 06 · Quyết toán, khoản hoàn và giải ngân mô phỏng

Ngày kiểm chứng 12/12/2026. Phạm vi gồm MySQL 8.4 cô lập và nhà cung cấp Mock. Lệnh chi chỉ được bật trong máy chủ kiểm thử khi `NODE_ENV=test`, `NEP_TEST_PAYMENT_PROVIDER=mock`, `NEP_TEST_FULFILLMENT=1` và `NEP_TEST_OUTBOUND=1`. Cần `NEP_TEST_COOPERATION=1` để xác minh tài khoản giải ngân của hộ trên cùng máy chủ.

## Số tiền và căn cứ

| Trường hợp | Cách ghi nhận |
| --- | --- |
| Hoàn thành | Dùng giá đã chốt của phiên bản cam kết và khoản đã phân bổ. Phí lấy theo phiên bản của đơn, làm tròn một lần trên tổng dịch vụ hợp lệ đến đồng. |
| Một phần | Hạng mục đã phục vụ đầy đủ dùng giá đã chốt. Hạng mục phục vụ một phần cần giá trị và lý do của Admin. Phần chưa phục vụ có giá trị hưởng bằng 0. |
| Hủy hoặc vắng mặt | Dùng nghĩa vụ đã chốt trong tiến trình hủy và No-show. Khoản bồi hoàn hợp lệ có phí giao dịch bằng 0. |
| Đổi lịch hoặc khoản thừa | Giữ nghĩa vụ hoàn đã ghi dưới nguồn gốc. Quyết toán dùng tiền dịch vụ còn lại và chỉ ghi thêm phần chênh chưa được ghi. |
| Sau giải ngân | Tạo phiên bản kế tiếp và giảm phí. Dùng phần đủ điều kiện còn ở đơn, còn thiếu tạo công nợ của hộ. Khoản hoàn có thể chưa đủ nguồn để lập lệnh. |

| Phép tính | Căn cứ |
| --- | --- |
| Giá trị dịch vụ hợp lệ | Tổng giá trị hạng mục đã phục vụ và được xác định có quyền hưởng, giới hạn theo tiền đã phân bổ còn lại. |
| Phí giao dịch | `round(dịch vụ hợp lệ × tỷ lệ đã chốt)` bằng số nguyên VNĐ. Mặc định thí điểm 3%. |
| Hộ được hưởng | Dịch vụ hợp lệ trừ phí, cộng bồi hoàn. Bù trừ đã được hộ đồng ý giảm số tiền của lệnh chi kế tiếp. |
| Công nợ sau giải ngân | Khoản hoàn mới trừ phần phí điều chỉnh giảm, trừ phần nghĩa vụ trả hộ có thể chuyển sang hoàn trong cùng đơn. |

Khi khoản dịch vụ được hưởng đã giảm nhưng quyết định không chỉ định hạng mục, phân bổ theo tỷ trọng giá trị hạng mục đã chốt. Hạng mục cuối còn tỷ trọng nhận phần đồng lẻ. Tổng phân bổ khớp đúng số được quyết toán. Voucher nâng cao, thuế và gói có điều kiện phân bổ riêng nằm ngoài cách tính này.

## Lệnh chi và xử lý tranh chấp

```mermaid
flowchart LR
    A[Đơn và phiên bản cam kết] --> B[Kết quả phục vụ hoặc quyết định hủy, No-show, tranh chấp]
    B --> C[Quyết toán có phiên bản và căn cứ]
    C --> D[Sổ chung phân bổ phí, hoàn và phải trả hộ]
    D --> E[Xác minh người nhận và dành tiền cùng transaction]
    E --> F[Admin có quyền nhận xử lý]
    F --> G[Sự kiện tiền ra Mock]
    G --> H[Đối chiếu số tiền, mã và tài khoản]
    H --> I[Đối soát đúng và ghi đã chi mô phỏng]
    H --> J[Giữ khoản dành khi thiếu căn cứ hoặc sai lệch]
```

```mermaid
stateDiagram-v2
    [*] --> Chờ_thực_hiện
    Chờ_thực_hiện --> Đang_thực_hiện
    Chờ_thực_hiện --> Tạm_khóa: Tranh chấp
    Chờ_thực_hiện --> Đã_hủy: Bỏ dành
    Tạm_khóa --> Đã_hủy: Giải quyết và phân bổ lại
    Đang_thực_hiện --> Chờ_đối_soát: Có kết quả Mock
    Đang_thực_hiện --> Chưa_rõ: Quá phiên hoặc phát sinh tranh chấp
    Chờ_đối_soát --> Chưa_rõ: Tranh chấp
    Chờ_đối_soát --> Hoàn_tất: Khớp
    Chờ_đối_soát --> Sai_lệch: Lệch tiền hoặc tài khoản
    Chưa_rõ --> Hoàn_tất: Tìm thấy bằng chứng Mock khớp
    Chờ_đối_soát --> Thất_bại: Mock xác nhận chưa chuyển
```

- Giải ngân tối đa 20 đơn mỗi lệnh, cùng hộ, cùng phiên bản tài khoản xác minh và cùng nguồn Mock. Mỗi dòng liên kết một quyết toán và một khoản dành tiền. Kiểm lại tài khoản, phiên bản và tranh chấp khi bắt đầu và trước khi tạo kết quả Mock.
- Lệnh hoàn dùng phần có nguồn của nghĩa vụ cùng đơn. Khi không có tài khoản chuyển gốc được xác thực trong Mock, khách gửi tài khoản và Admin xác minh căn cứ, phiên bản và phần số cuối. Nhóm chưa xác định chủ thể ở lại hàng tiền chưa phân bổ.
- Admin có quyền riêng theo nhóm đọc, xác minh, chốt, lập, thực hiện, đối soát và điều chỉnh. Bộ chạy UI gán toàn bộ nhóm quyền cho tài khoản Admin thử. Integration kiểm ca hai Admin tranh lệnh và ca Admin có quyền thực hiện thiếu quyền lập lệnh.
- Hạn hiển thị tính theo giờ Việt Nam, bỏ thứ Bảy và Chủ nhật. Dùng 2 ngày làm việc cho giải ngân và 3 ngày làm việc cho hoàn. Lượt lập lệnh bắt đầu từ danh sách đủ điều kiện do backend tính. Chưa có lịch ngày lễ hoặc bộ lập lệnh định kỳ tự động.
- Bút toán dùng cùng sổ đối ứng từ migration 009. Lệnh đang xử lý bị tranh chấp vẫn giữ nguồn cho đến khi tìm thấy kết quả Mock phù hợp. Khóa theo thứ tự người tham gia, hộ, đơn, lệnh chi, dòng sổ. [MySQL InnoDB Locking Reads](https://dev.mysql.com/doc/refman/8.4/en/innodb-locking-reads.html).

## Công nợ, dự phòng và bù trừ

Đơn mẫu 2.000.000 ₫ đã giải ngân 1.940.000 ₫. Sau quyết định hoàn 500.000 ₫, dịch vụ còn 1.500.000 ₫, phí còn 45.000 ₫, hộ hưởng cuối 1.455.000 ₫. Sổ giữ lịch sử đã chi, giảm phí 15.000 ₫ và ghi phải thu hộ 485.000 ₫. Phần tiền chưa thu được thể hiện là thiếu nguồn hoàn.

- Hộ lấy mã trả công nợ bằng Payment Claim, Intent và Receipt hiện có. Tiền về từng phần cấp nguồn cho đúng đơn có nghĩa vụ hoàn. Khoản thu hồi ứng dự phòng trước đó hoàn lại nguồn dự phòng, rồi mới cấp phần còn lại cho đơn.
- Hộ có thể chấp thuận hạn mức bù trừ cho một đơn có tiền được hưởng. Admin áp dụng bù trừ một lần, cùng hộ, sau quyết toán, khi tranh chấp đã xử lý. Ca 5.000.000 ₫ hợp lệ có phí 150.000 ₫, bù 485.000 ₫ và lệnh cuối 4.365.000 ₫.
- Ứng hoàn từ sổ vốn Mock của nền tảng cần quyền điều chỉnh và đủ số dư. Hạch toán phải thu không tạo nguồn khả dụng. Lô tiền của khách khác và sổ thu–hoàn thủ công nằm ngoài luồng này.

## ERD và API

```mermaid
erDiagram
    BOOKINGS ||--o{ FINANCE_SETTLEMENTS : versions
    RESERVATION_SETS ||--o{ FINANCE_SETTLEMENTS : commitment
    FINANCE_BOOKS ||--o{ FINANCE_SETTLEMENTS : ledger
    BOOKINGS ||--o| FINANCE_REFUND_RECIPIENTS : verifies
    HOUSEHOLDS ||--o{ FINANCE_OUTBOUND_ORDERS : beneficiary_scope
    FINANCE_OUTBOUND_ORDERS ||--o{ FINANCE_OUTBOUND_LINES : includes
    FINANCE_RESERVATIONS ||--o| FINANCE_OUTBOUND_LINES : reserves
    FINANCE_SETTLEMENTS o|--o{ FINANCE_OUTBOUND_LINES : supports
    FINANCE_OUTBOUND_ORDERS ||--o{ FINANCE_OUTBOUND_EVENTS : audits
    FINANCE_OUTBOUND_ORDERS ||--o| FINANCE_MOCK_OUTBOUND_TRANSFERS : reconciles
    PAYMENT_CLAIMS ||--o| FINANCE_DEBT_CLAIMS : recovers
    BOOKINGS ||--o{ FINANCE_DEBT_OFFSET_CONSENTS : consents
    FINANCE_BOOKS ||--o{ FINANCE_DEBT_MOVEMENTS : records
```

Migration 014 bổ sung chín bảng. Manifest 68 bảng nghiệp vụ và một bảng lịch sử, 201 khóa ngoại và 228 CHECK trên MySQL. [Migration 014](../../backend/migrations/014_settlement_disbursements.sql) · [Swagger](../../backend/src/bookings/openapi.js) · [API Inventory](04_API_INVENTORY.md) · [Ma trận 86 yêu cầu](02_REQUIREMENTS_TRACEABILITY.md).

## Kiểm thử và minh chứng

```powershell
npm.cmd run test:db:up
npm.cmd test
npm.cmd run test:integration
$env:NODE_ENV='test'
node --test --test-name-pattern='outbound Mock settles|Phase 06 validates' backend/test/integration/bookings.test.js
npm.cmd test --workspace frontend/admin-web
```

Flutter dùng `flutter test --no-pub` trong `frontend/mobile-app/tourism_ui`, `dart analyze` trên màn khách/hộ đã đổi và `scripts/build-mobile-web.ps1` để dựng hai bản Web. Hồi quy 013 dùng ảnh chụp mã nguồn và các tệp migration đến 013 trong thư mục cô lập. Kết quả 013, 014, các lượt kiểm lại và browser được ghi riêng, không cộng trùng.

| Nhóm kiểm thử | Kết quả |
| --- | --- |
| Hồi quy trên bản chụp Migration 013 | PASS 240/240. |
| Hồi quy diện rộng trên Migration 014 | Lượt đầu đạt 240/241. Một ca phí định kỳ thất bại vì hai bộ dữ liệu thử tạo cùng phiên bản chính sách hợp tác. Bộ booking đã được chạy lại sau khi sửa dữ liệu thử. |
| Migration 014 và dữ liệu lịch sử | PASS 17/17 ca theo nhóm. |
| Nhóm booking sau khi sửa fixture | PASS 48/48. Tách hộ của ca tiền ra và dùng chính sách có hiệu lực rõ ràng để tránh ảnh hưởng ca phí định kỳ. |
| Hai kịch bản trên mã cuối | PASS. Cấp lại mã, năm lần nhập sai, tranh thao tác, 72 giờ, không đủ tiền đến hạn, phục vụ một phần, đổi tài khoản, giải phóng tiền khi có kết quả thất bại, giữ tiền khi chưa rõ, ứng dự phòng và thu hồi/bù trừ. |
| Unit và giao diện | Backend 135/135, React 10/10, Flutter 99/99. Phân tích Dart và build Web đạt. |
| SePay Test Mode và giao dịch tiền thật | NOT RUN. |

Khi kiểm tra màn khách, lời nhắc đối soát cũ còn hiện do lấy tổng tiền chưa phân bổ theo lịch sử biên nhận. Đã chuyển lời nhắc sang số dư hiện tại và giữ dữ liệu biên nhận nguyên vẹn. Với đơn trả trước còn thiếu 280.000 ₫, khoản chuyển đến sau hạn được ghi vào tiền chưa phân bổ. Đơn tiếp tục chờ xác minh và chưa đủ điều kiện cấp mã check-in.

Chrome xác nhận khách gửi tài khoản hoàn ở Flutter. Admin xác minh, lập lệnh, ghi giao dịch và đối soát 20.000 ₫ qua React. Khách thấy trạng thái đã đối soát. Hộ thấy lệnh giải ngân No-show 120.000 ₫ trong màn Tài chính. Dữ liệu đầu vào lấy từ fixture chuẩn bị đơn No-show và điều chỉnh mốc thời gian trên schema thử để chạy được trong phiên kiểm thử.

[Ảnh khách theo dõi khoản hoàn](evidence/stage06/khach-khoan-hoan.png) · [Ảnh hộ xem giải ngân](evidence/stage06/ho-giai-ngan.png) · [Ảnh Admin đối soát](evidence/stage06/admin-doi-soat.png) · [JSON đối chứng](evidence/stage06/mock-outbound.json) · [Log và kết quả theo môi trường](evidence/stage06/test-summary.txt).

[TAP hồi quy 013](evidence/stage06/mysql-regression-013.tap) · [TAP hồi quy 014 lượt đầu](evidence/stage06/mysql-regression-014-first.tap) · [TAP nâng cấp 014](evidence/stage06/mysql-schema-014.tap) · [TAP chạy lại booking](evidence/stage06/mysql-bookings-rerun.tap) · [TAP trên mã cuối](evidence/stage06/mysql-final-gates.tap).

## Giới hạn và trạng thái nghiệm thu

- Kiểm chứng hiện tại dùng tiền ra Mock và schema cô lập. Chưa chạy SePay Test Mode trực tiếp, chưa đọc sao kê tiền ra và chưa nối cổng chi tự động. Dữ liệu webhook và giao dịch ngân hàng cần kiểm chứng trên môi trường phù hợp trước khi dùng. [SePay Developer — Đối soát giao dịch](https://developer.sepay.vn/vi/sepay-webhooks/doi-soat-giao-dich).
- Lệnh sai lệch hoặc chưa rõ kết quả ở hàng đợi và giữ khoản dành. Cần nhánh xử lý sai số hoặc chứng cứ ngoài Mock khi mở tích hợp ngân hàng.
- Công nợ do giảm phần dịch vụ thuộc hộ được hỗ trợ. Trách nhiệm tài chính riêng của nền tảng, các loại khoản phải thu khác và phân bổ voucher cần thêm chính sách. Hộ có thể xem, lấy mã trả thử và đồng ý bù trừ. Admin có thể áp dụng bù trừ đã chấp thuận và ứng từ dự phòng trong chi tiết đơn.
- Cần tài khoản có quyền cụ thể trong môi trường vận hành, kỳ lọc và cảnh báo quá hạn chủ động, tự lập lệnh theo lịch, cùng chứng từ xác minh trước khi cho thực chi. Bằng chứng Web và API hiện có không thay thế kiểm thử APK/iOS hoặc dữ liệu giao dịch thật.
- Migration chính chưa được áp dụng. Dừng tại Giai đoạn 06.
