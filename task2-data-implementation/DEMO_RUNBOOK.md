# Kịch bản trình diễn Task 2

Mốc D là **16/12/2026**, múi giờ Việt Nam. Mã ngắn trong bảng lấy từ API của đúng schema. Giữ nguyên schema chuẩn trong khi trình diễn các thao tác đọc. Dùng nhánh mới cho thao tác có ghi hoặc có chuyển đồng hồ.

## Chuẩn bị ba vai

| Vai | Tài khoản thử | Cửa vào |
|---|---|---|
| Khách vãng lai | Phiên trình duyệt chưa đăng nhập | Flutter khách cổng 5005, Khám phá |
| Khách H05 | G10, `guest-10@nep-demo.invalid` | Flutter khách cổng 5005, Chuyến đi |
| Hộ H05 | OWNER-H05, `owner-h05@nep-demo.invalid` | Flutter hộ cổng 5177, Tổng quan, Đơn đặt và Lịch |
| Admin | ADM01, `task2-admin@example.invalid` | React Admin cổng 5173, Quản trị cộng đồng và Tài chính |

Mật khẩu thử của schema chuẩn được tạo vào vùng Git-ignore `.cache/task2-data-implementation/runtime.json`. Mỗi vai dùng một phiên browser riêng. Khởi chạy qua [SEED_AND_RESTORE_GUIDE.md](SEED_AND_RESTORE_GUIDE.md).

## Trình diễn ba vai trên dữ liệu chuẩn

1. Khách vãng lai vào **Khám phá**, mở banner **Đi giữa vùng nước lợ (mô phỏng)** và xem kết quả Điểm phục vụ. Tìm **Sân Lúa Bếp Ấm** để xem các điểm và dịch vụ của H05. Mở nhóm Lưu trú, Đặt món và Trải nghiệm để so giá, đơn vị tính và nơi phục vụ.
2. Khách G10 vào **Chuyến đi**, tìm booking **BKD010** theo mã ngắn trong [final-booking-register.csv](final-booking-register.csv). Đọc hai phòng H05-R01, H05-R02 và bữa H05-S01. Dữ liệu chuẩn đã xác nhận và ghi tiền Mock cho đơn này. Giỏ đang thêm món hoặc phòng chưa giữ chỗ. Nếu kiểm bằng giao diện, có thể dừng ở bước báo giá để giữ nguyên mẫu.
3. Hộ H05 mở **Tổng quan** hoặc **Đơn đặt**. Xem BKD002 là đơn cần phản hồi trong thời hạn ghi nhận. Mở BKD010 để so khách, hạng mục, lịch và tổng tiền với G10. Chọn **Lịch** để xem khung đang mở và lịch chặn.
4. Admin mở **Đặt chỗ và sổ tiền**, tìm đúng mã ngắn của BKD010. Đối chiếu nguồn ONLINE, trạng thái, tổng tiền và ba hạng mục. Dùng BN01 và AR13 để xem hai luồng quản lý nội dung. AR13 giữ chờ duyệt.
5. Với thao tác từ chấp thuận, trả tiền, xác thực tới hoàn thành và đánh giá, chạy `proof-branch.mjs`. Khi cần phụ phí, ghi chú món, tranh chấp hoặc lệnh chi theo mã thiết kế, chạy `final-proof.mjs`. Hai công cụ chạy qua HTTP, tạo schema tạm và ghi lại từng mốc. Mở ứng dụng chuẩn sẽ vẫn thấy dữ liệu schema chuẩn.

## Các tình huống ngắn

| Tình huống | Tài khoản và đối tượng | Thao tác, kết quả cần thấy |
|---|---|---|
| H11 gia nhập | OWNER-H11, ADM01, H11-P01 | Admin thấy hồ sơ chờ duyệt và điểm còn là đề xuất. Dùng `proof-branch.mjs` để duyệt, sinh điểm, đổi vai và mở lịch trên nhánh riêng. |
| H12 chưa mở bán | OWNER-H12, H12-S01, H12-S02 | H12 xem nội dung đã chuẩn bị, S02 còn chờ duyệt, khách chưa thể gửi booking. |
| H10 hết hạn | OWNER-H10, H10 | Mở Hợp tác và xem EXPIRED, API xác nhận không nhận booking mới. |
| Gần đầy và hết chỗ | G15, H07-S04-T03, H05-S03-T03 | Quote 1 người ở slot 7/8 được, quote 2 người bị từ chối. Slot 8/8 từ chối thêm 1 người nếu các hold vẫn còn hiệu lực. |
| Giới hạn xe và lịch chặn | OWNER-H05, G15, H05-S05-T03, H05-Q01, BL02 | Quote 4 người hợp lệ, 5 người báo xung đột. Mở lịch chặn đã nạp và đối chiếu thời gian dọn. |
| Đơn trực tiếp | OWNER-H05/BKD054, OWNER-H06/BKD055, ADM01 | Tìm booking theo CSV, xem nguồn OFFLINE và nội dung khách đã đồng ý. BKD055 có thêm sổ thu và hoàn tiền trực tiếp. |
| Đổi lịch | G13/BKD028, G14/BKD029, G15/BKD030 | Đối chiếu lịch trước/sau. BKD028 và BKD029 đã áp lịch mới. BKD030 từ chối và giữ lịch cũ. |
| Hoàn Mock | ADM01, OWNER-H06, G13, BKD043 | Admin xem lệnh hoàn đã đối soát. So nghĩa vụ, khoản chi 425.000 đồng và số còn phải hoàn. |
| Phụ phí và dị ứng | G01, OWNER-H05, ADM01, BKD031 theo nhánh | Đọc ghi chú dị ứng của đơn menu, lấy mã đến, tạo đề xuất, khách xem và đồng ý, trả 98.000 đồng Mock rồi đối chiếu hạng mục mới. |
| Hoàn thành và đánh giá | G07, OWNER-H01, ADM01, BKD022/RV01 theo nhánh | Khách cung cấp mã, hộ ghi kết quả, hai bên xác nhận. Admin duyệt đánh giá và duyệt phản hồi riêng. |
| Tranh chấp và giải ngân | G15/H03 ở BKD045; G05/H06 ở BKD050 | Đọc JSON nhánh để xem tranh chấp đã có quyết định và lệnh giải ngân đã đối soát. BKD050 có dấu đối chiếu CSV từ ba vai. |

Mã ổn định và ID schema chuẩn nằm trong CSV và [validation-runtime.json](validation-runtime.json). Mã nhánh và ID trong [validation-final-proof.json](validation-final-proof.json) thuộc schema đã dọn. Tái tạo nhánh sẽ sinh ID mới. Trạng thái giữ chỗ phụ thuộc thời gian thực. Đọc lại snapshot khi giờ trình diễn thay đổi bằng `node task2-data-implementation/seed.mjs --verify-only`.
