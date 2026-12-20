# Kết quả dữ liệu vận hành

| Tình huống | Kết quả | Minh chứng |
|---|---|---|
| Phòng trống, sau đó giữ chỗ | PASS API, BKD001 đọc khả dụng trước và sau khi gửi đơn | `BKD001/before`, `BKD001/held` |
| Slot 8/8 | PASS API, H05-S03-T03 từ chối thêm một khách | `H05-S03-T03/party-1` |
| Slot 7/8 | PASS API, H07-S04-T03 còn nhận một khách và từ chối hai khách | `H07-S04-T03/party-1`, `party-2` |
| Bốn xe và yêu cầu năm khách | PASS API, một quote đủ bốn khách và một quote lỗi xung đột | `H05-S05-T03/party-4`, `party-5` |
| Chuẩn bị, dọn dẹp và lịch chặn | PASS API, BL02-PROBE bị từ chối tại đoạn giao thời gian dọn; BL01 làm phòng báo BLOCKED | `BL02-PROBE`, `BL01/overlap` |
| Đơn trực tiếp | PASS qua API, sáu đơn OFFLINE, kiểm tra sổ thu và hoàn BKD055 | `bookingCases` |
| Hủy giữ lịch trong khi chờ hộ | PASS API BKD034–BKD037, kiểm tra phòng BKD036 vẫn giữ | `BKD036/held` |
| Giải phóng khi hủy hoặc từ chối | PASS API lấy quote lại với BKD038–BKD040 và BKD057–BKD058 | Các khóa `/release` |
| Hết hạn tự giải phóng | PASS ở schema nhánh. GET trả EXPIRED, quote cùng slot cho giữ lại | `expiry` trong JSON nhánh |
| H09 và H10 | PASS API trạng thái EXPIRING và EXPIRED, H10 báo `acceptsBookings=false` | `H09/cooperation`, `H10/cooperation` |
| H12 chưa mở bán | PASS API, vẫn NOT_ACTIVATED và quote trả COOPERATION_INACTIVE | `H12/new-booking-blocked` |
| Đổi lịch | PASS API BKD028 đổi ngày phòng, BKD029 trả thêm Mock theo intent API, BKD030 từ chối phương án và giữ lịch cũ | `BKD028/change` đến `BKD030/change` |
| Hoàn tiền | PASS API nghĩa vụ hoàn, xác minh người nhận và đối soát BKD043 chi 425.000 đồng Mock | `BKD041/refund` đến `BKD044/refund` |
| Phục vụ, đánh giá và quyết toán | PASS ở schema nhánh cho BKD022 và RV01. Khoản giải ngân Mock 344.350 đồng lấy từ API | JSON nhánh |
| Phục vụ một phần và tranh chấp | PASS theo nhánh cho một ca PARTIALLY_SERVED tại H11 và đúng mã BKD045 tại H03. Khách mở tranh chấp, hộ trả lời, Admin RESTORE. | `partial`, `BKD045` |
| Phụ phí và ghi chú dị ứng | PASS theo nhánh cho BKD031–033. Khách chấp thuận và trả Mock ở BKD031, từ chối BKD032, xem khoản đang gửi ở BKD033. Đối chiếu snapshot dị ứng ở BKD031. | `BKD031`–`BKD033` |
| Quyết toán và lệnh chi BKD050 | PASS theo nhánh. Giá trị phục vụ 428.000 đồng, phí 12.840 đồng, lệnh chi Mock 415.160 đồng, đối chiếu CSV ba vai. | `BKD050` |

Hợp tác Mock đã thu phí trên API ở 10 hồ sơ theo trạng thái thiết kế. Báo cáo nguồn DEMO của schema chuẩn ghi khoản thu định kỳ **1.000.000 đồng**, khoản khách đã nộp **8.640.000 đồng**, khoản hoàn đã chi **425.000 đồng** theo kết quả API tại thời điểm ghi. Số quyết toán và giải ngân ở nhánh được ghi riêng.

[Kết quả schema chuẩn](validation-runtime.json) · [Kết quả nhánh gốc](validation-proof-branch.json) · [Kết quả nhánh bổ sung](validation-final-proof.json) · [Bảng nguyên nhân theo đơn](final-booking-register.csv)
