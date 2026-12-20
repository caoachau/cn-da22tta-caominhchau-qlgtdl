# Kết quả mười hành trình

| Mã | Kết quả | Phạm vi xác minh |
|---|---|---|
| J01 | PARTIAL, PASS UI phần khám phá | Flutter khách vãng lai thấy banner BN01 với ảnh, mở đích Điểm phục vụ, mở hồ sơ H05 và đọc AR12. Phân nhóm được đối chiếu qua API. BN02–BN05 còn BLOCKED vì thiếu ảnh. |
| J02 | PASS API | BKD001, phòng trống trước khi gửi, phòng được giữ sau khi gửi, khách/hộ/Admin thấy cùng mã và tổng. |
| J03 | PARTIAL, PASS UI trước khi gửi | Flutter khách thêm phòng và bữa theo menu của H05, nhập ghi chú dị ứng, rồi thấy cả hai hạng mục trong giỏ. API BKD010 xác nhận hai phòng và một bữa, có thanh toán Mock. Nhánh BKD031 xác nhận lưu ghi chú lên đơn và quyền đọc. Chưa chạy liền mạch thao tác gửi, hộ xác nhận và thanh toán trên UI cho đúng BKD010. |
| J04 | PARTIAL, PASS UI trước khi gửi | Flutter thêm phòng H01 và H05 vào cùng giỏ, có tổng toàn giỏ và từng nhóm hộ. Kiểm tra ở giai đoạn trước giữ chỗ. Ở API, cùng khách G14 đã có hai đơn tách cho H03 và H08, H03 bị từ chối đọc đơn H08. |
| J05 | PASS theo nhánh | Duyệt H11, cấp lại phiên vai hộ, sinh điểm phục vụ, kích hoạt hợp tác Mock, duyệt dịch vụ, hộ tự mở lịch và khách nhận quote. React Admin đọc được hồ sơ chờ duyệt của bản chuẩn. |
| J06 | PARTIAL, PASS API và theo nhánh | API kiểm sức chứa, thời gian dọn, chặn lịch. Nhánh kiểm xác thực đến, phục vụ một phần, phụ phí BKD031–033. Flutter hộ mở được màn hình Lịch. Các thao tác đón khách và phụ phí trên Flutter chưa có PASS UI. |
| J07 | PASS theo nhánh | BKD022 và RV01. Khách thấy đánh giá và phản hồi sau hai lần Admin duyệt riêng. Luồng này chưa chạy end-to-end trên UI trong lượt nghiệm thu. |
| J08 | PASS API | BKD054 cùng năm đơn trực tiếp khác. Nguồn OFFLINE và sổ thu/hoàn đọc được từ API. |
| J09 | PASS theo nhánh, UI NOT RUN | BKD050 hoàn thành, quyết toán, đối soát giải ngân 415.160 đồng Mock và có dấu băm CSV của ba vai. BKD042/BKD043 và báo cáo nguồn DEMO có dữ liệu API ở schema chuẩn. |
| J10 | PARTIAL UI/API | React Admin thấy danh mục, H11, BN01 và AR13. Khiếu nại BKD045 được hộ trả lời và Admin giải quyết trong nhánh. Các bước thao tác ghi của Admin được xác minh qua HTTP. |

Chữ PASS ghi theo đúng kênh thực hiện. Bằng chứng UI được chụp từ bản phát triển chạy với API Task 2. Bằng chứng API dùng cùng mã đơn, trạng thái và tổng tiền khi đọc từ từng vai. ID của schema nhánh có phạm vi riêng.

[React Admin](validation-admin-ui.json) · [Flutter lượt đầu](validation-flutter-ui.json) · [Trình duyệt lượt cuối](validation-final-ui.json) · [Schema chuẩn](validation-runtime.json) · [Nhánh thử](validation-proof-branch.json) · [Nhánh bổ sung](validation-final-proof.json)

### Ảnh thực tế trọng yếu

- [Flutter khách mở Trải nghiệm](flutter-customer-experiences.png)
- [Flutter hộ H05 mở danh mục Trải nghiệm](flutter-household-catalog.png)
- [React Admin kiểm tra taxonomy](admin-taxonomy.png)
- [React Admin xem H11 đang chờ duyệt](admin-pending-household.png)
- [Flutter khách mở khám phá với ảnh banner BN01](final-customer-banner.png)
- [Flutter khách đọc bài AR12](final-customer-article.png)
- [Flutter hộ H05 mở Lịch](final-household-calendar.png)
- [Flutter hiển thị giỏ chung nhiều hộ trước khi giữ chỗ](final-customer-multi-household-cart.png)
- [Flutter hiển thị giỏ phòng và bữa menu H05](final-customer-mixed-cart.png)

Trong lượt đầu, locator của bài AR12 chỉ thấy tiêu đề vì nội dung được vẽ trên canvas Flutter. Network timing của bước kiểm banner cũng không thấy ảnh qua locator HTML. Ảnh chụp thực tế cuối xác nhận hai đoạn bài viết và nền banner đều hiện. Bước bấm banner tới danh mục Điểm phục vụ được xác nhận riêng bằng trình duyệt.

Flutter cũng đã mở chi tiết phòng, ẩm thực, trải nghiệm và đặc sản. Các thao tác ghi lịch mở bán, đón khách, chấp thuận phụ phí, hoàn thành, đánh giá và xem chứng từ theo đúng các đơn thiết kế còn NOT RUN trên UI đầu-cuối. Kết quả HTTP hoặc nhánh được ghi ở từng hành trình.
