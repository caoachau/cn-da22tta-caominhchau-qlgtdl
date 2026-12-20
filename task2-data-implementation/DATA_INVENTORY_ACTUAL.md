# Dữ liệu thực tế

Snapshot chuẩn được kiểm tra ngày **16/12/2026**, múi giờ Asia/Ho_Chi_Minh, trên một schema MySQL test cô lập. Số bản ghi là số ID thực tế đối chiếu qua API. [JSON theo ID và owner](validation-runtime.json)

| Nhóm | Thiết kế | Đã nạp vào schema chuẩn | Ghi nhận |
|---|---:|---:|---|
| Tài khoản khách | 15 | 15 | Cộng thêm 12 tài khoản hộ và một Admin test |
| Danh mục | 9 | 9 | 7 SERVICE và 2 PRODUCT |
| Hộ | 12 | 12 | 11 đã duyệt, H11 chờ duyệt |
| Điểm | 18 | 17 | Điểm H11 còn nằm trong đề xuất hồ sơ |
| Phòng | 16 | 16 | 16 công khai |
| Ẩm thực | 18 | 18 | Offer theo thực đơn hoặc hộ lên món |
| Trải nghiệm | 24 | 24 | Có một dịch vụ H12 chờ duyệt |
| Gói một suất | 12 | 12 | Một suất là một hạng mục đặt chỗ |
| Dịch vụ bổ trợ | 6 | 6 | Tại điểm theo lịch |
| Offer | 63 | 63 | Đối chiếu ID và giá |
| Món | 27 | 27 | Lưu trong addon của offer, không có bảng món riêng |
| Đặc sản | 20 | 20 | 19 công khai, 1 bản nháp |
| Bài viết | 16 | 16 | 14 công khai, 1 chờ duyệt, 1 bản nháp |
| Banner | 5 | 1 | BN01 ID 1 đã bật, BN02–BN05 chờ ảnh phù hợp có URL HTTPS |
| Tài nguyên | 16 | 16 | 14 phân bổ tài nguyên ở các khung đã nạp |
| Khung giờ | 240 | 114 | 112 OPEN, 2 DRAFT. 126 khung còn ngoài snapshot chuẩn |
| Lịch chặn | 3 | 3 | Ca xung đột BL02-PROBE bị API từ chối |
| Booking | 60 | 37 | 31 ONLINE, 6 OFFLINE |
| Ca đánh giá | 5 | 0 | RV01 đã chạy ở nhánh riêng |
| Danh sách chuẩn bị ảnh | 285 | 1 công bố | Hai ảnh dùng biên tập, 282 vị trí còn thiếu |

Tại thời điểm đọc API, 37 đơn gồm **19 CONFIRMED**, **9 PENDING**, **7 CANCELLED** và **2 REJECTED**. Trong nhóm CONFIRMED có các đơn chờ hộ xác nhận hủy. Thời hạn giữ và thanh toán có thể làm số liệu thay đổi sau giờ kiểm tra.

Hai schema nhánh đã chứng minh J05, RV01, một ca hết hạn, cùng sáu mã đơn thiết kế BKD022, BKD031–033, BKD045 và BKD050. Hai schema tạm được dọn theo run marker. [Nhánh gốc](validation-proof-branch.json) · [Nhánh bổ sung](validation-final-proof.json)
