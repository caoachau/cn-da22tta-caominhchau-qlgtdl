# Chốt bàn giao phân hệ tài chính Nếp.

Chủ dự án chấp nhận kết quả Phase 00–07 và đợt chỉnh sửa cuối ngày 15/12/2026 trong phạm vi Mock trên MySQL cô lập với Migration 016. Phân hệ chuyển sang bảo trì. Việc tiếp theo của sản phẩm là rà soát chất lượng và hồi quy các luồng liên vai.

## Bản chụp và cấu hình

- Bản bàn giao nằm tại nhánh cục bộ `review/finance-phase07-final`. Bản chụp mã và minh chứng `f4ef9b7` kế thừa `review/finance-phase07` tại `7e858ad444ac0aa62870e73c02f5c483a486e265`. Các commit bảo trì sau bản chụp ghi cập nhật kiểm thử và hồ sơ. Chạy `git rev-parse review/finance-phase07-final` để lấy đầy đủ mã commit bàn giao.
- Cấu hình đã nghiệm thu dùng MySQL Docker cục bộ, máy chủ `backend/test/support/ui-server.js`, `NODE_ENV=test`, `NEP_TEST_PAYMENT_PROVIDER=mock` và các cờ `NEP_TEST_COOPERATION=1`, `NEP_TEST_FULFILLMENT=1`, `NEP_TEST_OUTBOUND=1`. Gom giải ngân theo lịch là cấu hình riêng của Mock. Xem lệnh dựng và cổng UI trong [hướng dẫn demo](FINANCE_DEMO_GUIDE.md).
- Hồi quy MySQL đạt 245/245 qua lượt chính và lượt chạy lại sau khi Docker gián đoạn. Backend unit đạt 137/137, React Admin đạt 12/12, Flutter đạt 99/99 ca dùng chung cùng một ca khởi động cho mỗi ứng dụng. Hai APK debug đã build và kiểm chữ ký. [Log và kết quả](evidence/final-fixes-2026-12-15/test-summary.txt) · [Ma trận 86 yêu cầu](02_REQUIREMENTS_TRACEABILITY.md)

## Quy tắc đã chốt để bảo trì

- `BALANCE_EXPIRED` giữ quy tắc của bản đã duyệt. Trong hai giờ trước hạn trả phần còn lại, hệ thống có thể gửi một nhắc. Khi quá hạn trước khi có hoạt động phục vụ, hệ thống đóng đơn và ghi quyền hoàn phần thực thu đủ điều kiện. Trường hợp đã có dấu vết phục vụ chuyển sang xác minh. Mốc hủy tự nguyện 24/72 giờ và tỷ lệ bảo đảm thuộc chính sách riêng. [Đối chiếu đợt cuối](16_FINAL_FIXES.md)
- Voucher giữ phạm vi và nguồn tài trợ đã chấp nhận. Quyết toán hậu kỳ giữ lịch sử nguồn tài trợ, giá áp dụng và căn cứ hoàn. Thu hồi tài trợ sau khi đã sử dụng là quyết định riêng của chủ dự án. [Đối chiếu số tiền hai nguồn](evidence/stage07/finance-assertions.json)
- Adapter SePay và hướng dẫn cấu hình Test Mode nằm trong bộ nguồn bàn giao. Mốc nghiệm thu SePay trực tiếp là `NOT RUN`. [Cấu hình và các ca cần thử](FINANCE_PRODUCTION_GAPS.md)

## Hạn chế còn lại

| Phạm vi | Mốc còn thiếu |
|---|---|
| Nhắc việc | Lịch nghỉ lễ và quy tắc nhắc gia hạn, tranh chấp, công nợ theo SLA. |
| Giao diện | Kiểm từng luồng trên điện thoại thật, iOS, màn hình dài và các liên kết lọc chi tiết từ Dashboard. |
| Chứng từ | PDF, hóa đơn điện tử, chứng từ ngân hàng, báo cáo thuế và đối chiếu sao kê. |
| Vận hành | SePay Test Mode trực tiếp, API chi thật, phê duyệt chi độc lập, quy trình xử lý sai lệch và nghiệm thu môi trường production. |
| Chính sách | Quyết định vận hành về gia hạn trả phần còn lại, trường hợp đã phục vụ một phần khi quá hạn và thu hồi tài trợ đã sử dụng. |

Android chạy trên điện thoại thật hoặc giả lập, iOS và SePay Test Mode trực tiếp được ghi `NOT RUN`. [Hướng dẫn thử Android qua LAN](ANDROID_LAN_TEST_GUIDE.md) · [Hạn chế vận hành chi tiết](FINANCE_PRODUCTION_GAPS.md)

## Rà soát toàn sản phẩm trong chế độ bảo trì

Kiểm tra ban đầu qua 38 điểm API và liên kết Web trên cả ba vai. Chạy lại trên checkout Git riêng xác nhận 137 ca backend unit và 12 ca React, đồng thời build React Admin thành công. Năm ca Chrome về duyệt nội dung, ảnh, tài khoản và phản ánh đạt sau khi cập nhật bài kiểm thử để đi từ **Tổng quan quản trị** vào **Hộ dân**. Cập nhật này chỉ sửa điều hướng của bộ kiểm thử.

Lượt Flutter Web đi qua **Cá nhân** để vào tài khoản. Ca khách hỏi dịch vụ và nhận phản hồi của hộ đạt. Ba ca tự động còn dừng ở điểm điều hướng hoặc định vị giao diện gồm **Chọn lịch** trong giỏ hỗn hợp, thẻ mã đơn trong luồng đổi lịch, và nút **Chuyến đi** ở màn sửa hồ sơ trước khi gửi duyệt hộ. Chưa có kết luận chạy đầu đến cuối cho ba ca trong đợt rà soát này. Các ca đó thuộc danh sách bảo trì giao diện và kiểm thử, tách khỏi kết quả tài chính Mock đã nghiệm thu.

Đợt rà soát tiếp theo dựa trên bộ MySQL cô lập và tài khoản thử riêng. Đi theo thứ tự đăng ký và phân quyền, duyệt hộ và nội dung, lịch và sức chứa, giỏ và đặt chỗ, phục vụ và hủy, tài chính Mock, đánh giá và phản ánh. Với mỗi lỗi, lưu vai, thiết bị, mã đơn hoặc mã hỗ trợ và bước tái hiện. Các hạn chế trên chỉ chuyển thành đầu việc triển khai khi có yêu cầu riêng.
