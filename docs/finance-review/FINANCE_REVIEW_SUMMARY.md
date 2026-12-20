# Tổng hợp rà soát tài chính Nếp

**Chốt bàn giao.** Chủ dự án chấp nhận bản Mock của Phase 00–07 và đợt chỉnh sửa cuối ngày 15/12/2026. Phân hệ chuyển sang bảo trì cùng đợt rà soát toàn sản phẩm. [Biên bản chốt](FINAL_FINANCE_HANDOVER.md) · [Thử APK qua LAN](ANDROID_LAN_TEST_GUIDE.md)

**Đợt chỉnh sửa cuối sau Phase 07, 15/12/2026.** Đã cập nhật phép chiếu trạng thái theo Ledger dùng chung cho ba vai, phụ phí trong lúc phục vụ, báo cáo hộ theo nguồn, luồng bù trừ, Sidebar Admin và chứng từ. [Kết quả và minh chứng mới](16_FINAL_FIXES.md) · [Ma trận 86 yêu cầu](02_REQUIREMENTS_TRACEABILITY.md)

**Mốc Giai đoạn 07, 14/12/2026.** Báo cáo, sổ chi phí, voucher hai nguồn, chứng từ CSV, các tình huống lệnh chi và xử lý thiếu phần còn lại đã có bản chạy Mock trên schema 016. Hồi quy MySQL đạt 244/244. Ma trận mới phân loại 63 PARTIAL, 22 MOCK và 1 NOT IMPLEMENTED trên 86 yêu cầu. [Nghiệm thu](FINAL_FINANCE_ACCEPTANCE.md) · [Kiểm thử](FINAL_FINANCE_TEST_MATRIX.md) · [Hướng dẫn chạy](FINANCE_DEMO_GUIDE.md) · [Giới hạn vận hành](FINANCE_PRODUCTION_GAPS.md)

## Kết quả rà soát gốc

Báo cáo dưới đây ghi nhận mốc rà soát 11/12/2026. Xem kết quả triển khai và kiểm thử mới tại [Giai đoạn 00–01](11_STAGE_00_01.md), [Giai đoạn 02–03](12_STAGE_02_03.md), [Giai đoạn 04–05](13_STAGE_04_05.md), [Giai đoạn 06](14_STAGE_06.md) và [bảng đối chiếu 86 mục cập nhật](02_REQUIREMENTS_TRACEABILITY.md).

**Nếp đã có sổ thu và hoàn do hộ ghi, báo cáo thu chi hộ và một luồng thanh toán mô phỏng trên cả ba giao diện. Phân hệ tài chính theo Master Specification chưa sẵn sàng vận hành tiền thật.** Ngày rà soát 11/12/2026.

Chúng tôi đối chiếu đủ **27 phần và 86 mục đánh số**. Phần XXVII có bảng nghiệm thu riêng, không tính thêm vào 86 mục. Kết quả theo trạng thái gốc: **37 PARTIAL, 8 MOCK, 1 UI ONLY, 37 NOT IMPLEMENTED, 3 ISSUE**. Không có mục được gắn COMPLETED theo tiêu chí đầy đủ toàn mục; các phần nhỏ đã hoạt động vẫn có bằng chứng cụ thể.

## Kết quả kiểm chứng quan trọng

- Cùng đơn demo `DC-000001` hiển thị **Đã xác nhận, đã áp 400.000 đ, còn 0 đ** trên Flutter khách, Flutter hộ và React Admin. MySQL có ba dòng 50.000, 70.000, 280.000 đ, hai intent và không có ghi nhận ở sổ thu thủ công. [Ảnh ba vai](06_UI_REVIEW.md) · [API đã lọc](evidence/booking-projections.json) · [Dữ liệu](evidence/database-review.json).
- Kiểm thử MySQL xác nhận cùng một mã yêu cầu chỉ ghi một giao dịch demo và đơn hết hạn/đã hủy không tự mở lại. Sổ thu–hoàn cũ có test hạn mức, giao dịch đảo và phân quyền. Các kiểm chứng này không thay thế webhook hoặc lệnh chi ngân hàng. [Kiểm thử](07_TEST_RESULTS.md).
- Trên schema cô lập thứ hai, chạy luồng đổi lịch → hủy → ghi hoàn thủ công **120.000 đ** → giải quyết phản ánh. Đồng nhất trạng thái và chứng từ giữa ba UI, ba API và MySQL. [Luồng và ảnh](05_FINANCIAL_WORKFLOWS.md#luồng-cũ-chạy-riêng-ở-5019).
- Đọc lịch sử migration ở cổng chính xác nhận **001–007 đã áp dụng, 008 đang chờ**. Hai bảng của 008 có dữ liệu trên DB demo. Chỉ đọc môi trường chính trong đợt rà soát. [DDL và môi trường](03_DATABASE_AND_ERD.md).
- Hồi quy backend **230/232 ca đạt**. Hai lỗi do test dựng survey còn kỳ vọng 35 bảng trong khi DB dựng được 42, và mapping ERD cũ thiếu 7 bảng. Cần cập nhật kỳ vọng theo version rồi kiểm lại cấu trúc. [Bằng chứng](07_TEST_RESULTS.md#hai-lỗi-của-bộ-hồi-quy-rộng) · [R17](08_RISKS_AND_GAPS.md).
- Luồng cũ vẫn cho hộ tự báo hoàn thành sau giờ kết thúc. Đặc tả yêu cầu căn cứ phục vụ và xác nhận hai chiều, nên trạng thái hiện tại không đủ cơ sở để xây lệnh chi trực tiếp. Danh sách demo cũng chưa phân biệt chờ hộ với chờ trả trước. [Quy trình và điểm lệch](05_FINANCIAL_WORKFLOWS.md).

## Mức độ sẵn sàng

| Khía cạnh | Đánh giá |
|---|---|
| Mã nguồn | Đã có lát cắt mô phỏng, sổ thủ công, chi phí hộ, yêu cầu hủy/đổi lịch và phản ánh. Chưa có webhook SePay, hợp tác/thu kỳ, công thức hủy, quyết toán, giải ngân, đối soát ngân hàng, công nợ hoặc doanh thu nền tảng. |
| Tích hợp | Ba giao diện đọc được cùng giao dịch demo. Customer không có QR hoặc tự thanh toán thật. Cổng chính không bật tính năng mô phỏng. |
| Kiểm thử | Có unit, API/MySQL, Flutter, React, build và browser. Kịch bản chưa có nghiệp vụ được ghi NOT RUN. Không lấy pass của demo thay cho nghiệm thu tiền thật. |
| Nghiệp vụ | Giữ chỗ → hộ đồng ý → trả trước demo → xác nhận → trả balance demo đã chạy. Chặng xác thực phục vụ → đủ căn cứ → quyết toán → chi và đối soát chưa có. |
| Sẵn sàng demo | Có thể trình diễn thanh toán mô phỏng cô lập và sổ thủ công hiện hữu. Không trình bày là toàn bộ vòng đời tài chính. |
| Sẵn sàng vận hành | Chưa đạt. Cần mô hình nhận/chi tách rõ, chính sách phiên bản, sổ nghĩa vụ và lock tranh chấp, xác minh ngân hàng và test từ đầu đến cuối. |

Những nội dung cần chủ dự án xem xét trước khi phát triển tiếp là cấu hình SePay Sandbox, mô hình và thẩm quyền thu/chi, xác nhận biểu phí và thời hạn, quy tắc hủy và tiền bồi hoàn, điều kiện chứng minh đã phục vụ, cách đối soát và xử lý công nợ. [Các quyết định](10_POLICY_DECISIONS.md) · [Rủi ro ưu tiên](08_RISKS_AND_GAPS.md).

## Hồ sơ bàn giao

| Tài liệu | Nội dung |
|---|---|
| [01 · Báo cáo triển khai](01_IMPLEMENTATION_REPORT.md) | Hiện trạng và 30 nhóm nghiệp vụ |
| [02 · Đối chiếu yêu cầu](02_REQUIREMENTS_TRACEABILITY.md) | 27 phần, 86 mục và tiêu chí nghiệm thu |
| [03 · Dữ liệu và ERD](03_DATABASE_AND_ERD.md) | DDL, constraint, quan hệ, nguồn tiền và migration |
| [04 · API](04_API_INVENTORY.md) | Endpoint, vai trò, liên kết mã và kiểm thử |
| [05 · Workflow](05_FINANCIAL_WORKFLOWS.md) | Luồng tiền, hủy/đổi lịch, phản ánh, đồng bộ |
| [06 · Ba giao diện](06_UI_REVIEW.md) | Ảnh chụp thật và chức năng chưa có |
| [07 · Kiểm thử](07_TEST_RESULTS.md) | Kịch bản bắt buộc, ca phụ, kết quả kỹ thuật |
| [08 · Rủi ro](08_RISKS_AND_GAPS.md) | P0–P3, vị trí và hướng xử lý |
| [09 · Thay đổi mã nguồn](09_SOURCE_CHANGELOG.md) | Branch, HEAD, file, môi trường và dependency |
| [10 · Quyết định](10_POLICY_DECISIONS.md) | Các khác biệt, giả định và quyết định cần chốt |
| [Minh chứng](evidence/) | Ảnh, test log, snapshot Git, API và DB đã lọc |

## Thống kê theo phần đặc tả

Trong cột **Một phần** gộp PARTIAL, MOCK, UI ONLY và BACKEND ONLY để mỗi mục chỉ tính một lần. Xem [số đếm gốc](evidence/traceability-counts.json) để tách các trạng thái.

<!-- generated-status-table -->
| Nhóm nghiệp vụ | Tổng yêu cầu | Hoàn thành | Một phần | Chưa làm | Chưa kiểm chứng | Có lỗi |
|---|---:|---:|---:|---:|---:|---:|
| I · MỤC TIÊU VÀ PHẠM VI | 3 | 0 | 2 | 0 | 0 | 1 |
| II · MÔ HÌNH KINH DOANH VÀ DOANH THU | 3 | 0 | 0 | 3 | 0 | 0 |
| III · HỢP TÁC VÀ PHÍ ĐỊNH KỲ | 5 | 0 | 2 | 3 | 0 | 0 |
| IV · THANH TOÁN ĐƠN DỊCH VỤ | 3 | 0 | 3 | 0 | 0 | 0 |
| V · TÍCH HỢP SEPAY VÀ XÁC THỰC GIAO DỊCH | 4 | 0 | 3 | 1 | 0 | 0 |
| VI · QUẢN LÝ KHOẢN TIỀN CHỜ GIẢI NGÂN | 1 | 0 | 0 | 1 | 0 | 0 |
| VII · XÁC THỰC QUÁ TRÌNH PHỤC VỤ | 4 | 0 | 3 | 1 | 0 | 0 |
| VIII · XÁC NHẬN HOÀN THÀNH | 3 | 0 | 0 | 2 | 0 | 1 |
| IX · CHÍNH SÁCH HỦY VÀ HOÀN TIỀN | 6 | 0 | 4 | 2 | 0 | 0 |
| X · THAY ĐỔI ĐƠN VÀ THANH TOÁN BỔ SUNG | 3 | 0 | 2 | 1 | 0 | 0 |
| XI · TRANH CHẤP VÀ BẰNG CHỨNG | 3 | 0 | 2 | 1 | 0 | 0 |
| XII · QUYẾT TOÁN ĐƠN | 3 | 0 | 0 | 3 | 0 | 0 |
| XIII · GIẢI NGÂN CHO HỘ DÂN | 4 | 0 | 0 | 4 | 0 | 0 |
| XIV · HOÀN TIỀN SAU GIẢI NGÂN | 3 | 0 | 0 | 3 | 0 | 0 |
| XV · CÔNG NỢ VÀ QUẢN LÝ NGUỒN TIỀN | 2 | 0 | 0 | 2 | 0 | 0 |
| XVI · KHUYẾN MÃI VÀ VOUCHER | 2 | 0 | 1 | 1 | 0 | 0 |
| XVII · SỔ GIAO DỊCH VÀ ĐỐI SOÁT | 3 | 0 | 1 | 2 | 0 | 0 |
| XVIII · GIAO DIỆN PHÍA KHÁCH DU LỊCH | 3 | 0 | 3 | 0 | 0 | 0 |
| XIX · GIAO DIỆN PHÍA HỘ DÂN | 3 | 0 | 2 | 1 | 0 | 0 |
| XX · GIAO DIỆN ADMIN | 4 | 0 | 1 | 3 | 0 | 0 |
| XXI · KIỂM SOÁT QUYỀN HẠN VÀ RỦI RO | 3 | 0 | 2 | 1 | 0 | 0 |
| XXII · KIẾN TRÚC BACKEND VÀ DỮ LIỆU | 5 | 0 | 5 | 0 | 0 | 0 |
| XXIII · CHỨNG TỪ VÀ BÁO CÁO | 2 | 0 | 2 | 0 | 0 | 0 |
| XXIV · KIỂM THỬ VÀ NGHIỆM THU | 5 | 0 | 4 | 1 | 0 | 0 |
| XXV · PHẠM VI VÀ THỨ TỰ TRIỂN KHAI | 3 | 0 | 2 | 1 | 0 | 0 |
| XXVI · AN TOÀN TRIỂN KHAI VÀ YÊU CẦU BÀN GIAO | 3 | 0 | 2 | 0 | 0 | 1 |
| **Tổng** | 86 | 0 | 46 | 37 | 0 | 3 |
