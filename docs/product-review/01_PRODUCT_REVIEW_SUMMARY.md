# 01. Rà soát sản phẩm Nếp. sau nghiệm thu tài chính

Kết quả trong tài liệu này thuộc lần rà soát ngày 15/12/2026. [Báo cáo hoàn thiện ngày 16/12/2026](13_PRODUCT_FIXES.md) ghi thay đổi và kết quả chạy lại.

**Ngày lập hồ sơ** 15/12/2026, giờ Việt Nam  
**Bản đối chiếu** review/finance-phase07-final, commit e5cd9da5ebba35d72c641fa1e7e6a7303c3e47d2  
**Môi trường** Flutter Web khách và hộ dân, React Admin, API loopback, MySQL 8.4 thử nghiệm và nhà cung cấp Mock.

## Kết quả chính

| Hạng mục | Kết quả |
|---|---|
| Ba lỗi Flutter Web tồn đọng | Kịch bản gốc còn 3 FAIL tại ba điểm tìm phần tử. Cả ba thao tác đối chứng đi qua đúng màn hoặc đúng nhóm và có API đọc lại. Chưa có bằng chứng lỗi Backend tại ba điểm đó. |
| Luồng liên vai | Kiểm 8 cụm API liên vai và xác minh trên Web việc khách đăng ký, gửi hồ sơ có avatar và điểm đầu, Admin duyệt và vai chuyển sang HOUSEHOLD. Đơn hỗn hợp DC-000009 chạy từ lịch, báo giá, giữ chỗ, thanh toán Mock đến check-in, phục vụ, hoàn thành, quyết toán và đánh giá. Khách, hộ và Admin cùng thấy 600.000 đ và trạng thái hoàn thành. Hộ và Admin cùng thấy 582.000 đ đã giải ngân Mock. |
| Kiểm kê và ảnh | Kiểm kê Swagger 281 đường dẫn, 325 operation, 73 bảng kể cả bảng kiểm thử, 25 mục điều hướng Admin, 154 lớp widget Flutter và 530 nhãn khai báo tìm thấy. Mục lục ảnh chỉ xác nhận bề mặt đã chụp. |
| Hồi quy | Backend unit 137 PASS, React unit 12 PASS, Flutter component/widget 99 PASS. MySQL 245/245 PASS, 0 FAIL, 0 bỏ qua. Hai Flutter Web và React Admin build thành công. |
| Hạn chế ưu tiên | Chuyến đi trống theo nhóm mặc định dễ gây hiểu nhầm. Tổng quan hộ đưa đơn bắt đầu ngày 13/12 vào nhóm đón khách ngày 15–16/12 nếu lịch còn giao nhau. Hộ cần nhận biết việc tiếp theo từ dịch vụ đến lịch mở. Chi tiết đơn và đường đi qua hồ sơ cần tín hiệu điều hướng rõ hơn. Sản phẩm địa phương có catalogue và nhắn hộ, chưa có bằng chứng API đặt mua riêng. |

Trạng thái nghiệm thu tài chính giữ nguyên trong phạm vi Mock. Ca SePay trực tiếp, APK trên thiết bị thật, giao dịch thật và vận hành production ở trạng thái **NOT RUN**. Không mở Phase 08, giữ nguyên mã, assertion, chính sách, dữ liệu chính và Git ref bàn giao. [Kết quả kiểm thử](11_TEST_RESULTS.md) · [Đăng ký lỗi](10_BUG_AND_GAP_REGISTER.md)

## Hồ sơ đọc theo mục đích

- **Kiểm kê và phạm vi** [02. Kiểm kê chức năng](02_FEATURE_INVENTORY.md) · [06. Backend và API](06_BACKEND_API_REVIEW.md) · [07. MySQL](07_DATABASE_REVIEW.md)
- **Ứng dụng đang chạy** [03. Khách](03_CUSTOMER_APP_REVIEW.md) · [04. Hộ dân](04_HOUSEHOLD_APP_REVIEW.md) · [05. Admin](05_ADMIN_WEB_REVIEW.md) · [Mục lục ảnh](evidence/SCREEN_INDEX.md)
- **Kết quả và chẩn đoán** [08. Luồng liên vai](08_CROSS_ROLE_WORKFLOWS.md) · [09. UI/UX](09_UI_UX_REVIEW.md) · [10. Lỗi và khoảng trống](10_BUG_AND_GAP_REGISTER.md) · [11. Test](11_TEST_RESULTS.md)
- **Quyết định của chủ dự án** [12. Đề xuất cải tiến](12_PROPOSED_IMPROVEMENTS.md)

Các ảnh và JSON thuộc dữ liệu tổng hợp trên DB cô lập. Trace lịch sử đi kèm được lược token và mật khẩu test. Kết quả đơn vị, tích hợp API, walkthrough Web và quan sát nguồn được gắn nhãn riêng để tránh suy rộng mức nghiệm thu.
