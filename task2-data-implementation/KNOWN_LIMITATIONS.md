# Phần chờ xác minh và phạm vi còn thiếu

| Mã | Trạng thái | Chi tiết |
|---|---|---|
| T2-01 | BLOCKED một phần | 282 vị trí thiếu ảnh đúng chủ thể và quyền sử dụng. Người xem sẽ thấy khung giữ chỗ ở nhiều mục. Ưu tiên bộ ảnh H01, H05, phòng, bữa theo menu và trải nghiệm. [Bảng ảnh](final-media-register.csv) |
| T2-02 | BLOCKED | Bài viết hiện nhận kind/title/body. Hai ảnh biên tập được bàn giao ngoài API. |
| T2-03 | BLOCKED một phần | BN01 đã chạy. BN02–BN05 chưa có ảnh đủ quyền và URL HTTPS cho phòng, ẩm thực, trải nghiệm và đặc sản. Khi có ảnh, kiểm lại cả đích và cửa sổ hiển thị từng banner. |
| T2-04 | PASS API; UI NOT RUN | Bốn bản NepQuality và ba probe đã tái phân loại trong schema cũ. Các hành động duyệt thực hiện qua API. |
| T2-05 | BLOCKED | Khung lịch D hoặc lịch sử đã qua tại thời điểm nạp; đồng hồ nghiệp vụ Mock chỉ điều khiển một số thao tác. Các khung H10 theo kịch bản lịch sử và H12-S02 chờ duyệt được giữ theo thiết kế. |
| T2-06 | PARTIAL | BKD022, BKD031–033, BKD045, BKD050 đạt theo nhánh. 17 mã ngoài chuẩn chưa có minh chứng đúng mã thiết kế. Các biến thể phục vụ một phần, đánh giá và quyết toán còn thiếu nên được tái tạo bằng nhánh có cùng mốc giờ nghiệp vụ. [Bảng từng mã](final-booking-register.csv) |
| T2-07 | PENDING | Giá, thời lượng, số khách và địa điểm hẹn đều là giả lập. Cần xác minh thực địa trước khi bật chỉ đường. |
| T2-08 | PENDING | Các hold và intent trong schema chuẩn có thời hạn thực. Sau ngày D, số lượng ID vẫn còn nhưng trạng thái có thể tự chuyển. |
| T2-09 | BLOCKED sửa ứng dụng | Flutter hộ hiển thị tiền với tiền tố `T?` trên thẻ Trải nghiệm. Đã tái hiện tại H05 → Dịch vụ → Trải nghiệm. Kỳ vọng hiển thị `Từ`; nguồn đang chứa ký tự `T?` ở `management.dart:1186`. Giá số từ API đúng. [Ảnh thực tế](flutter-household-catalog.png) |
| T2-10 | PENDING biên tập | Tên H05-S05 lặp chữ “mô phỏng” từ thiết kế gốc; giữ nguyên đầu vào để đối chiếu bản ghi và snapshot của lượt này. |

Các phần thử với clock được ghi theo mốc và schema riêng. Một ca thử thành công ở schema nhánh không làm tăng số lượng bản ghi của schema chuẩn. Đối chiếu trạng thái thực thi và nguồn minh chứng trong [CROSS_ROLE_RESULTS.md](CROSS_ROLE_RESULTS.md).
