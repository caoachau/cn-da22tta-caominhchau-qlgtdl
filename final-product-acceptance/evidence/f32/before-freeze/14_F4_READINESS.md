# Điều kiện chuyển F4

Trạng thái đề xuất **chờ chủ dự án chốt**. Có thể trình diễn các lát cắt chạy trên dữ liệu chuẩn và phát lại nhánh Mock theo kịch bản. Mức nghiệm thu hiện tại là PARTIAL theo ma trận. [Ma trận](12_PRODUCT_ACCEPTANCE_MATRIX.md)

| Hạng mục | Điều kiện quyết định |
|---|---|
| Luồng và hồi quy | Giải ngân đã đi qua UI từ quyết toán đến sổ hộ trên F3.2. Chủ dự án xét kết quả hồi quy và phạm vi Mock trước khi đóng gói. [Hồi quy](11_REGRESSION_RESULTS.md) · [Liên vai](06_CROSS_ROLE_E2E_RESULTS.md) |
| Nội dung | Giữ bộ dữ liệu Task 2. Kiểm CTA của BN04 trên trang công khai trong cửa sổ 19/12 07:00 đến 30/12 21:00 giờ Việt Nam. Các vị trí ảnh còn thiếu cần nguồn đủ quyền. [Dữ liệu và media](02_MEDIA_AND_DATA_RESULTS.md) |
| Mã ứng dụng | F3.1 xử lý bốn P2. F3.2 xử lý đường lập lệnh giải ngân và đối chứng lệnh sau khi tải lại. Còn quyết định phạm vi xử lý lỗi Flutter debug khi quay lại từ Hợp tác và gia hạn. [Sửa lỗi](10_FIX_AND_APPROVAL_REGISTER.md) · [Đăng ký lỗi](09_BUG_REGISTER.md) |
| Môi trường | Phân biệt Flutter Web debug, Mock và thiết bị thật. Nghiệm thu tiền thật, SePay trực tiếp hoặc triển khai production là quyết định khác. |

F3.2 dừng ở bàn giao để chủ dự án nghiệm thu. [Chuẩn bị chạy demo](../task2-data-implementation/SEED_AND_RESTORE_GUIDE.md)
