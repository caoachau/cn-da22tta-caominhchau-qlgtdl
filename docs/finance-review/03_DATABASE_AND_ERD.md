# Cơ sở dữ liệu và ERD

## Giai đoạn 07 · Schema 016

MySQL 8.4.11 trong môi trường thử có **72 bảng nghiệp vụ, một bảng lịch sử migration, 208 khóa ngoại và 232 CHECK tính cả bảng lịch sử**. Migration 015 thêm chi phí và sự kiện ghi nhận. Migration 016 thêm chương trình voucher và lần sử dụng, cập nhật các loại bút toán cho phép. Migration 001–014 giữ nguyên nội dung. [DDL 015](../../backend/migrations/015_finance_reporting.sql) · [DDL 016](../../backend/migrations/016_finance_vouchers.sql) · [Luồng tiền](15_STAGE_07.md)

```mermaid
erDiagram
    USERS ||--o{ FINANCE_PLATFORM_EXPENSES : records
    USERS ||--o{ FINANCE_PLATFORM_EXPENSE_EVENTS : confirms
    FINANCE_PLATFORM_EXPENSES ||--o{ FINANCE_PLATFORM_EXPENSE_EVENTS : records_history
    HOUSEHOLDS ||--o{ FINANCE_VOUCHERS : offers
    FINANCE_VOUCHERS ||--o{ FINANCE_VOUCHER_USES : tracks
    BOOKINGS ||--o| FINANCE_VOUCHER_USES : snapshots
    BOOKINGS ||--o{ FINANCE_BOOKS : separates_provider
    FINANCE_BOOKS ||--o{ FINANCE_JOURNAL : records
    FINANCE_BOOKS ||--o{ FINANCE_SETTLEMENTS : settles
    FINANCE_OUTBOUND_ORDERS ||--o{ FINANCE_OUTBOUND_LINES : contains
    BOOKINGS ||--o{ FINANCE_OUTBOUND_LINES : funded_by
    PAYMENT_CLAIMS ||--o{ COOPERATION_FEE_MONTHS : recognizes
```

| Migration | Dữ liệu |
|---|---|
| 001–008 | Tài khoản, catalog, booking, lịch, thông tin vận hành, sổ thủ công và thanh toán demo cũ. |
| 009–010 | Ledger đối ứng, chính sách, chứng từ và giao dịch có nhà cung cấp. |
| 011 | Hợp tác, xác minh tài khoản nhận, kỳ phí và ghi nhận hàng tháng. |
| 012–013 | Xác thực phục vụ, kết quả, tranh chấp, nghĩa vụ và điều chỉnh tiền. |
| 014 | Phiên bản quyết toán, người nhận khoản hoàn, lệnh và kết quả Mock, công nợ và bù trừ. |
| 015–016 | Khoản chi phí, sự kiện chi phí, ưu đãi và nguồn tài trợ. |

## Mốc Giai đoạn 06 và trước đó

Migration 014 bổ sung quyết toán, tài khoản khách nhận hoàn, lệnh chi, dòng lệnh, sự kiện, kết quả Mock, mã thanh toán công nợ, biến động công nợ và chấp thuận bù trừ. Schema kiểm thử có 68 bảng nghiệp vụ, một bảng lịch sử, 201 khóa ngoại và 228 CHECK. [ERD Giai đoạn 06](14_STAGE_06.md#erd-và-api) · [DDL 014](../../backend/migrations/014_settlement_disbursements.sql).

Migration 012–013 thêm sáu bảng để lưu chính sách, xác thực và sự kiện phục vụ, tranh chấp, quyết định nghĩa vụ và phương án điều chỉnh. Schema kiểm thử có 59 bảng nghiệp vụ và một bảng lịch sử migration. Xem [ERD của Giai đoạn 04–05](13_STAGE_04_05.md#điều-chỉnh-và-tranh-chấp), [DDL 012](../../backend/migrations/012_fulfillment_and_claims.sql) và [DDL 013](../../backend/migrations/013_booking_adjustments.sql).

## Mốc rà soát 11/12/2026

Repo dùng MySQL/InnoDB, `mysql2/promise` và DDL được version hóa. Quét các thư mục nguồn không tìm thấy `schema.prisma` hoặc Prisma Client. Schema có thể kiểm chứng bằng [DDL nền](../../backend/migrations/002_compact_v3.sql), [008](../../backend/migrations/008_booking_demo_payments.sql) và [bộ đọc migration](../../backend/src/migrations.js).

```mermaid
erDiagram
    USERS ||--o{ HOUSEHOLDS : owns
    HOUSEHOLDS ||--o{ BOOKINGS : receives
    USERS o|--o{ BOOKINGS : books_online
    BOOKINGS ||--o{ RESERVATION_SETS : versions
    RESERVATION_SETS ||--o{ BOOKING_ITEMS : contains
    BOOKINGS ||--o{ FINANCIAL_ENTRIES : host_manual
    FINANCIAL_ENTRIES o|--o{ FINANCIAL_ENTRIES : agreement_or_reversal
    FINANCIAL_ENTRIES ||--o{ DEPOSIT_CREDITS : original_receipt
    DEPOSIT_CREDITS ||--o{ DEPOSIT_CREDIT_MOVEMENTS : allocates
    BOOKINGS ||--o{ DEPOSIT_CREDIT_MOVEMENTS : applied_to
    HOUSEHOLDS ||--o{ HOUSEHOLD_EXPENSES : records
    BOOKINGS ||--o{ BOOKING_PAYMENT_INTENTS : demo_advance_or_balance
    BOOKING_PAYMENT_INTENTS ||--o{ BOOKING_DEMO_PAYMENT_TRANSACTIONS : allocates
    USERS ||--o{ BOOKING_DEMO_PAYMENT_TRANSACTIONS : records_as_admin
    BOOKINGS o|--o{ COMPLAINTS : supports
    BOOKINGS o|--o{ SCHEDULE_REQUESTS : cancels_or_reschedules
    SCHEDULE_REQUESTS ||--o{ BOOKING_PROPOSALS : versions
    BOOKINGS o|--o{ ACTIVITY_EVENTS : tracks_status
```

Sơ đồ chỉ thể hiện thực thể có trong repo. `activity_events` cũng lưu thao tác audit theo `entity_type/entity_id`; không phải mọi sự kiện audit đều điền FK `booking_id`. Chi phí hộ độc lập với đơn. Hộ có thể ghi đơn ngoài mà không cần `customer_user_id`.

| Bảng | Trường và quan hệ chính | Unique/index và giữ lịch sử |
|---|---|---|
| `booking_payment_intents` mới trong 008 | `id`, `booking_id`, `purpose`, `reference_code`, `required_vnd`, `expires_at`, `created_at`; FK tới `bookings` | Unique `(booking_id,purpose)` và `reference_code`; số tiền >0. Không có cột payment status; ứng dụng suy ra từ số đã áp, hạn và trạng thái đơn. |
| `booking_demo_payment_transactions` mới trong 008 | `id`, `intent_id`, `request_key`, `recorded_by`, `received_vnd`, `applied_vnd`, `received_at`; FK tới intent và user | Unique `(intent_id,request_key)`; check `0 ≤ applied ≤ received`, `received > 0`. Append theo endpoint hiện tại. `request_key` là idempotency demo, không phải ID ngân hàng. |
| `bookings`, `reservation_sets`, `booking_items` | Nguồn, trạng thái, hạn giữ, tổng, set hiện hành, item và snapshot. Mã chính sách demo ở `bookings.terms_snapshot.contract.demoPaymentPolicy` | Unique mã booking, FK theo phạm vi hộ, index hold/thời gian. Giữ set cũ khi chấp nhận đổi lịch. 008 không ALTER. Hạn giữ được cập nhật cho đơn demo khi tạo intent. |
| `financial_entries` trước 008 | `household_id`, `booking_id`, `recorded_by`, `entry_type`, `amount_vnd`, `receipt_purpose`, `payment_method`, `agreement_id`, `reverses_entry_id`, `occurred_at`, `external_reference`, `evidence`, `note` | Unique `reverses_entry_id`. Index hộ/thời gian, đơn/thời gian và thỏa thuận. FK cùng đơn/hộ cho thỏa thuận, FK tới khoản đảo. Idempotency ở `evidence` dưới khóa đơn, mã tham chiếu ngoài không unique. |
| `household_expenses` | Hộ, người nhập, `client_key`, số tiền, mô tả, ngày chi, `voided_at` | Unique `(household_id,client_key)`; index hộ/ngày. Vô hiệu khoản chi thay vì xóa. |
| `deposit_credits`, `deposit_credit_movements` | Khoản cọc chuyển tiếp theo hộ/biên nhận gốc; có snapshot người hưởng, điều khoản, hạn. Movement `APPLY`/`RESTORE` gắn booking, số tiền, đồng thuận và nguồn cần hoàn nguyên. | `credit_code` unique; `(household_id,operation_key)` unique mỗi bảng; index khoản cọc/thời điểm và booking. DDL, ownership rule và test ràng buộc có sẵn, chưa thấy API/Flutter/React vận hành luồng cọc chuyển tiếp. Đây không phải sổ công nợ nền tảng. |
| `schedule_requests`, `booking_proposals` | Dời lịch, yêu cầu riêng, hủy; base set và ngày quyết định | Unique generated `active_cancel_booking_id` cho một yêu cầu hủy đang mở mỗi đơn; giữ phiên bản phương án. |
| `complaints`, `activity_events`, `idempotency_keys` | Phản ánh văn bản và phản hồi Admin; trạng thái/actor/after-data; lưu kết quả lệnh idempotent | Cơ chế hiện hữu hỗ trợ truy vết và chống lặp thao tác. Không có FK ánh xạ sang quyết toán hoặc lệnh chi. |

### Trạng thái và phân loại tiền

- Nguồn booking hiện có `ONLINE`, `OFFLINE`, `CUSTOM_PROPOSAL`. Trạng thái lưu `PENDING`, `CONFIRMED`, `REJECTED`, `EXPIRED`, `CANCELLED`, `COMPLETED`, `NO_SHOW`, `INTERRUPTED`. `CANCEL_REQUESTED` là trạng thái hiển thị suy ra từ yêu cầu hủy đang mở. `NO_SHOW`, `INTERRUPTED` tồn tại trong schema nhưng thiếu lệnh nghiệp vụ tương ứng ở router booking hiện tại.
- Sổ hộ có `RECEIPT`, `REFUND_AGREEMENT`, `REFUND_ADJUSTMENT`, `REFUND`, `OTHER_INCOME`, `EXPENSE`; API ghi sổ theo booking nhận bốn loại đầu. `RECEIPT` tách `DEPOSIT`/`BALANCE`; hình thức `CASH`, `BANK_TRANSFER`, `OTHER`. Chi phí ghi ở workspace dùng bảng riêng.
- Số tiền dùng VND nguyên, bảng tiền kiểu `DECIMAL(15,0)`. Hai intent demo là `BOOKING_ADVANCE` và `BOOKING_BALANCE`. Trạng thái ngân hàng và trạng thái lệnh chi chưa tồn tại.
- Schema survey có trạng thái cọc chuyển tiếp `ACTIVE`, `SUSPENDED`, `EXPIRED`, `CLOSED`, cùng `COMPLAINT`/`INCIDENT` ở phản ánh và quan hệ incident–hạng mục/bàn giao tài nguyên. Đây là phần cấu trúc có test ràng buộc, chưa nối nghiệp vụ tài chính, check-in và nộp bằng chứng trên ba giao diện. [Migration 003](../../backend/migrations/003_survey_schema.sql), [test survey schema](../../backend/test/integration/survey-schema.test.js).

| Phân loại theo đặc tả | Hiện trạng |
|---|---|
| Tiền thực thu | `RECEIPT` là số hộ khai đã thu, không phải xác nhận ngân hàng. `received_vnd` ở demo là tiền giả lập. Chưa có nguồn thực thu của Nếp. |
| Tiền chờ hoàn thành | Không có nghĩa vụ tài chính được dành riêng. `applied_vnd` chỉ là tiền demo gắn với giá trị đơn. |
| Tiền phải trả hộ | Chưa có settlement hoặc payable. `completedValueVnd` là tổng giá trị đơn hoàn thành theo ngày đóng. |
| Tiền phải hoàn khách | Sổ hộ suy ra `thỏa thuận + điều chỉnh − thực hoàn`, giới hạn theo tiền hộ ghi thu. Chưa có số nghĩa vụ hoàn từ ngân hàng, lệnh hoàn và xác nhận chi. |
| Tiền tranh chấp | Bảng phản ánh không khóa/phân bổ khoản tiền. |
| Doanh thu nền tảng | Chưa ghi nhận. Tổng booking, giá trị hoàn thành, thu ròng tại hộ là các đại lượng khác tiền phí nền tảng. |
| Công nợ | Chưa có receivable/debt recovery. Số dư đơn không biểu diễn công nợ sau chi. |
| Nguồn tiền riêng của nền tảng | Chưa có bảng quỹ hoặc bút toán tách tài sản của Nếp với nghĩa vụ người dùng. |

### Migration và môi trường

| Version | Nội dung liên quan | Cổng chính 5000 | MySQL demo cô lập |
|---|---|---|---|
| 001 | Baseline legacy, có các bảng thu hoàn ban đầu | Lịch sử APPLIED | Harness survey khởi tạo từ 002 |
| 002 | Schema compact, booking nhiều hạng mục, sổ thủ công | APPLIED | Có cấu trúc |
| 003 | Uplift survey, set/snapshot/điều chỉnh | APPLIED | Có cấu trúc |
| 004 | Vòng đời và unique hủy | APPLIED | Có cấu trúc |
| 005 | Duyệt đánh giá, không mở luồng tài chính | APPLIED | Có cấu trúc |
| 006 | Workspace hộ, chi phí và tiện ích | APPLIED | Có cấu trúc |
| 007 | Banner khách, không mở luồng tài chính | APPLIED | Có cấu trúc |
| 008 | Hai bảng thanh toán mô phỏng, ba FK, ba CHECK | **Pending** | Đã chạy DDL, đọc được các bảng và dòng của `DC-000001` |

[Ảnh chụp dữ liệu kiểm tra chỉ đọc](evidence/database-review.json). Cổng chính ở đây chỉ môi trường được cấu hình trong repo ở thời điểm kiểm tra. Môi trường triển khai bên ngoài, nhà cung cấp và Sandbox SePay chưa xác minh. Harness chạy DDL trên schema mới, không dùng `schema_migrations` của cổng chính. Manifest kỳ vọng 41 bảng nghiệp vụ và 127 FK, khác với đếm cả bảng kỹ thuật.
