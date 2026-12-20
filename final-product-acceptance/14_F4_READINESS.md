# Điều kiện chuyển F4

**SOURCE FREEZE – READY FOR F4.** Commit `5e7d585ae836f6c307dd865d3c01410143f6997e` đạt 504/504 ca hồi quy và 29/29 kịch bản Playwright. Các mức nghiệm thu theo chức năng và môi trường tiếp tục được ghi riêng trong ma trận. [Hồi quy](11_REGRESSION_RESULTS.md) · [Ma trận](12_PRODUCT_ACCEPTANCE_MATRIX.md)

| Hạng mục | Điều kiện quyết định |
|---|---|
| Luồng và hồi quy | Giải ngân đã đi qua UI từ quyết toán đến sổ hộ. Luồng kích hoạt hộ chạy lại qua giao diện và kiểm việc rời màn trong lúc tải. [Hồi quy](11_REGRESSION_RESULTS.md) · [Liên vai](06_CROSS_ROLE_E2E_RESULTS.md) |
| Nội dung | Giữ bộ dữ liệu Task 2. Kiểm CTA của BN04 trên trang công khai trong cửa sổ 19/12 07:00 đến 30/12 21:00 giờ Việt Nam. Các vị trí ảnh còn thiếu cần nguồn đủ quyền. [Dữ liệu và media](02_MEDIA_AND_DATA_RESULTS.md) |
| Mã ứng dụng | Source Freeze đã xử lý lỗi callback Flutter khi quay lại từ Hợp tác và gia hạn. Mẫu tương tự ở mục Tài chính và giải ngân được ghi riêng tại SF-R01, chờ quyết định phạm vi kiểm tra và sửa. [Sửa lỗi](10_FIX_AND_APPROVAL_REGISTER.md) · [Đăng ký lỗi](09_BUG_REGISTER.md) |
| Môi trường | Kiểm thử trên Flutter Web debug, Chrome, React Admin qua Vite, MySQL cô lập và Mock. Android trên thiết bị, SePay trực tiếp và production chưa được nghiệm thu trong đợt này. |

Chỉ bắt đầu F4 và đóng gói theo yêu cầu riêng của chủ dự án. [Chuẩn bị chạy demo](../task2-data-implementation/SEED_AND_RESTORE_GUIDE.md)
