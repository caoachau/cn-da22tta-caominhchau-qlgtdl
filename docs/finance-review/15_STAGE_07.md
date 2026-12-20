# Giai đoạn 07 · Hoàn thiện tài chính Nếp.

Mốc bàn giao ngày 14/12/2026. Phạm vi triển khai là Mock trên MySQL thử cô lập. Sổ tiền của đơn ngoài nền tảng tiếp tục dùng quy trình thu–hoàn thủ công. Xem [kết quả nghiệm thu](FINAL_FINANCE_ACCEPTANCE.md), [ma trận kiểm thử](FINAL_FINANCE_TEST_MATRIX.md), [hướng dẫn demo](FINANCE_DEMO_GUIDE.md) và [điều kiện vận hành thực tế](FINANCE_PRODUCTION_GAPS.md).

## Dòng tiền và số liệu

```mermaid
flowchart TD
    A[Khách trả tiền theo mã] --> B[Receipt và Ledger]
    B --> C[Chưa phân bổ]
    B --> D[Chờ phục vụ]
    D --> E[Chờ quyết toán khi kết thúc]
    E --> F[Quyết toán theo hạng mục]
    F --> G[Phí giao dịch]
    F --> H[Phải trả hộ]
    F --> I[Phải hoàn khách]
    H --> J[Khoản dành giải ngân]
    I --> K[Khoản dành hoàn]
    J --> L[Thao tác và đối soát Mock]
    K --> L
    L --> M[Đã giải ngân hoặc đã hoàn]
    H --> N[Tạm giữ khi có tranh chấp]
    J --> N
    M --> O[Điều chỉnh sau chi]
    O --> P[Công nợ hộ khi hộ chịu trách nhiệm]
    O --> Q[Nghĩa vụ riêng của Nếp khi nền tảng chịu trách nhiệm]
    Q --> R[Dự phòng Nếp hoặc nghĩa vụ đang thiếu nguồn]
    S[Vốn voucher Nếp] --> T[Đã dành theo mã và đơn]
    T --> F
    U[Phí hợp tác đã thu] --> V[Doanh thu theo tháng sử dụng hoàn tất]
    G --> W[Báo cáo trong kỳ]
    V --> W
    X[Chi phí nội bộ có căn cứ] --> W
```

| Chỉ tiêu | Cách tính |
|---|---|
| GMV | Tổng giá trị khách cam kết hiện hành của đơn tạo trong kỳ, sau giảm giá. Cùng một đơn chỉ đếm một lần. |
| Cơ cấu phòng và dịch vụ | Tổng giá trị các hạng mục gốc trong đơn thuộc kỳ. Cơ cấu trước giảm giá có thể khác GMV. |
| Giá trị dịch vụ | Tổng tăng hoặc giảm giá trị phục vụ khi phiên bản quyết toán được ghi. |
| Khách đã chuyển | Tổng tiền vào `FUNDING_INPUT` trên sổ gắn đơn. Phiếu chuyển thừa được giữ trong nguồn chưa phân bổ cho tới khi đủ căn cứ. |
| Doanh thu thuần | Phí kỳ đã ghi nhận cộng phí giao dịch ghi sổ, trừ bút toán giảm phí. |
| Lợi nhuận trước thuế | Doanh thu thuần trừ chi phí ghi nhận, gồm các khoản hệ thống ghi nhận từ hỗ trợ do nền tảng chịu và voucher Nếp đã sử dụng. |
| Số dư | Bút toán vào trừ bút toán ra tại `asOf`. Tiền đã dành nằm ở tài khoản dành chi. Công nợ là khoản phải thu. |

Số liệu kỳ nhận từ 00:00 ngày đầu tới hết ngày cuối theo UTC+7. Số dư và hàng đợi phản ánh thời điểm truy vấn. Báo cáo chi tiết theo hộ hoặc hạng mục không phân bổ chi phí chung. Tiền thực thu phí kỳ lấy khoản đã áp dụng vào hóa đơn. Điều chỉnh phí đi theo kỳ bút toán điều chỉnh. CSV dùng cùng bộ lọc và phép tính như báo cáo JSON.

## Trạng thái và căn cứ xử lý

| Trường hợp | Xử lý |
|---|---|
| `READY` / `EXECUTING` | Lệnh giữ riêng nguồn đã dành. Admin phụ trách nhận xử lý theo quyền. |
| `RECONCILING` | Có kết quả thực hiện Mock đang chờ đối chiếu với lệnh, số tiền và người nhận. |
| `UNKNOWN` / `MISMATCH` | Giữ khoản đã dành. Ghi căn cứ xác minh vào lịch sử. Mock có thể xác minh không chuyển khi khóa lệnh và sổ mô phỏng chứng minh chưa có kết quả. |
| `BLOCKED` trước chi | Có thể hủy lệnh nhóm, giữ khoản thuộc hồ sơ tranh chấp và lập lệnh mới cho các nghĩa vụ đủ điều kiện. |
| `COMPLETED` | Ghi đã hoàn hoặc đã giải ngân trên Ledger sau khi đối chiếu thành công. |
| Quá hạn phần còn lại | Nhắc trong hai giờ cuối trước hạn. Đơn chưa bắt đầu và không vướng tranh chấp đóng khi quá hạn, giải phóng chỗ và ghi phải hoàn phần thực thu hợp lệ. Đơn có căn cứ đã bắt đầu chuyển sang kiểm tra. |
| Phần hoàn do lỗi Nếp | Ghi nghĩa vụ nền tảng riêng sau quyết toán, giữ quyền lợi hộ. Chỉ cấp từ nguồn Nếp khả dụng, phần thiếu có căn cứ và hiển thị để Admin xử lý. |

Chi phí nội bộ có số tiền, khoản mục, ngày phát sinh, căn cứ, người tạo và lịch sử xác nhận. Admin được ghi đã thanh toán hoặc hủy khoản chưa thanh toán. Điều chỉnh khoản đã thanh toán cần quy trình kế toán riêng. API không phát sinh thanh toán khi ghi nhận chi phí.

## Voucher và chính sách

- Mỗi đơn áp dụng tối đa một mã thuộc hộ, với giá trị cố định hoặc tỷ lệ, ngưỡng tối thiểu, trần, hiệu lực, số lượt và ngân sách. Mã và bên tài trợ được lưu cùng cam kết. Thêm vào giỏ và báo giá chưa dành suất voucher. Giữ đơn kiểm lại đồng thời trên chủ chương trình.
- Hộ tài trợ trên đơn 1.000.000 ₫, giảm 100.000 ₫ và phí 3%. Khách trả 900.000 ₫, phí 27.000 ₫, hộ hưởng 873.000 ₫.
- Nếp tài trợ cùng kịch bản. Khách trả 900.000 ₫, Nếp dùng 100.000 ₫ từ vốn riêng, phí 30.000 ₫, hộ hưởng 970.000 ₫. Khi phục vụ một phần, phần bảo trợ được phân theo giá trị phục vụ và dư chưa sử dụng trả lại nguồn của chương trình. Khi đã quyết toán, luồng hiện tại vẫn giữ bảo trợ đã sử dụng trong sổ. Phần hoàn khách luôn giới hạn theo thực thu của khách.
- Scheduler Mock có thể gom lệnh giải ngân từ 09:00 giờ Việt Nam với cờ bật riêng và ID tài khoản thử. Lệnh được lập theo hộ, tối đa 20 đơn mỗi lệnh, theo khả dụng và khóa giao dịch. Admin đối soát Mock là bước riêng. Hạn ngày làm việc bỏ thứ Bảy và Chủ nhật. Các ngày nghỉ lễ chưa có dữ liệu cấu hình.

[ERD và migration](03_DATABASE_AND_ERD.md) · [API và Swagger](04_API_INVENTORY.md) · [86 yêu cầu](02_REQUIREMENTS_TRACEABILITY.md) · [Minh chứng Giai đoạn 07](evidence/stage07)
