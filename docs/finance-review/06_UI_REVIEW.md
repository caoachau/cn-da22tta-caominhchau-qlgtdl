# Giao diện ba vai

## Giai đoạn 07

Admin có Tổng quan tài chính, hàng đợi kiểm tra lệnh và quản lý chi phí, ưu đãi. Khách có tiến trình hoàn và tải chứng từ CSV theo quyền. Hộ có bảng kê giải ngân, chứng từ theo đơn và tạo voucher do hộ tài trợ. [Ảnh minh chứng ba vai](evidence/stage07) · [Nghiệm thu](FINAL_FINANCE_ACCEPTANCE.md)

Ảnh dưới đây chụp Chrome từ ứng dụng đang chạy trên `5009/mobile/`, `5187/` và `5186/`. Dữ liệu là fixture MySQL cô lập. Đây là ảnh giao diện đã tích hợp với API, không phải mockup thiết kế và không đại diện giao dịch ngân hàng. Các màn được ghi “chưa có” không có ảnh giả lập thay thế.

## Flutter khách

| Màn hoặc chức năng yêu cầu | Hiện trạng | Ảnh / mã nguồn |
|---|---|---|
| Thanh toán, tiến trình và lịch sử thanh toán | Chi tiết hiển thị số đã áp, số còn lại, hạn/mã intent khi đang thanh toán. Có lịch sử trạng thái và chỗ xem chứng từ thủ công; chưa có lịch sử chuyển khoản nền tảng chuyên biệt hay thao tác khách tự trả. | [Chi tiết đơn demo](evidence/guest-payment.png), [BookingDetailPage](../../frontend/mobile-app/tourism_ui/lib/src/live/bookings.dart) |
| Mã QR thanh toán | Chưa có. Mã chữ NEP ở demo không phải VietQR. | [Xử lý intent](../../backend/src/bookings/demo-payment.js) |
| Activity Center | Chuyến đi có Cần xử lý, Sắp tới, Theo lịch hôm nay, Yêu cầu và Lịch sử. | [Chuyến đi](evidence/guest-activity.png), [customer workspace](../../frontend/mobile-app/tourism_ui/lib/src/live/customer_workspace.dart) |
| Check-in | Chưa có nút/mã xác thực khách đến. | [API](04_API_INVENTORY.md) |
| Tiến trình phục vụ và xác nhận hoàn thành | Khách xem lịch, hạng mục và trạng thái. Không có nhận dịch vụ/đồng xác nhận ở phía khách. | [Chi tiết đơn](evidence/guest-payment.png) |
| Thanh toán bổ sung | Chưa có. Đề nghị đổi ngày/giờ sẵn có cho đơn thường. | [Màn phương án](../../frontend/mobile-app/tourism_ui/lib/src/live/proposals.dart) |
| Hủy | Đơn hợp lệ có nút Yêu cầu hủy, nhập lý do. Cần hộ xác nhận để nhả chỗ. | [Hộp thoại hủy](evidence/guest-cancel.png) |
| Hoàn | Đơn thường xem thu/hoàn do hộ ghi. Demo có cảnh báo khoản cần đối soát, chưa có trạng thái tiền đang chuyển. | [Chi tiết giao diện](../../frontend/mobile-app/tourism_ui/lib/src/live/bookings.dart) |
| Khiếu nại và bằng chứng | “Cần hỗ trợ / Báo vấn đề” vào form phản ánh Admin, có thông tin đơn và ô mô tả. Chưa có tệp bằng chứng theo vụ. | [Gửi phản ánh](evidence/guest-complaint.png), [customer support](../../frontend/mobile-app/tourism_ui/lib/src/live/customer_support.dart) |
| Chứng từ | Dòng sổ và lịch sử hiển thị trong đơn, chưa có biên nhận tải về hay sao kê nền tảng. | [Chi tiết giao diện](../../frontend/mobile-app/tourism_ui/lib/src/live/bookings.dart) |

## Flutter hộ dân

| Màn hoặc chức năng yêu cầu | Hiện trạng | Ảnh / mã nguồn |
|---|---|---|
| Kích hoạt, thỏa thuận, đóng phí và gia hạn | Có hồ sơ và Admin duyệt. Chưa có module giao diện hợp tác tài chính, kỳ/đóng phí/gia hạn. | [Quản lý hộ](../../frontend/mobile-app/tourism_ui/lib/src/live/host_workspace.dart) |
| Xác thực khách đến, kết quả từng mục và tiến trình | Có agenda dự kiến và chi tiết đơn. Hộ có thể đồng ý phục vụ; nút hoàn thành hiện hữu chốt toàn bộ hạng mục đủ điều kiện cũ. Chưa có check-in xác thực và ghi từng kết quả/ngoại lệ. | [Chi tiết hộ](evidence/host-payment.png) |
| Bằng chứng và phụ phí | Có mô tả, chat/trao đổi và phụ phí ở lúc đặt. Chưa có tải bằng chứng theo vụ hoặc ghi phụ thu sau đặt. | [Màn booking](../../frontend/mobile-app/tourism_ui/lib/src/live/bookings.dart) |
| Tài chính, giải ngân, phí và công nợ | Có thu–hoàn sổ hộ và báo cáo/ghi chi phí. Chi tiết demo xem khoản đã trả. Chưa có giải ngân, phí giao dịch nền tảng và công nợ. | [Báo cáo hộ](evidence/host-finance-report.png), [Thanh toán demo](evidence/host-payment.png) |
| Báo cáo đối soát và ngân hàng nhận tiền | Report là tổng hợp nội bộ của hộ. Chưa có đối soát sao kê hay màn khai/xác minh tài khoản nhận giải ngân. | [Host report](../../frontend/mobile-app/tourism_ui/lib/src/live/host_business.dart) |

## React Admin

| Màn hoặc chức năng yêu cầu | Hiện trạng | Ảnh / mã nguồn |
|---|---|---|
| Dashboard tài chính, doanh thu và chi phí | Có trang Đặt chỗ và sổ tiền, chưa có P&L hoặc nghĩa vụ dòng tiền nền tảng. | [Sổ tiền](evidence/admin-manual-ledger.png) |
| Tiền vào, bất thường, nhật ký | Chi tiết đơn demo có ô số tiền giả lập, từng dòng nhận/áp, tiền cần đối soát. Có lịch sử booking và sổ tay riêng. Chưa có hàng đợi webhook, sai mã, log ngân hàng hoặc nhật ký quản trị tài chính chuyên biệt. | [Chi tiết demo](evidence/admin-payment.png), [Bookings.jsx](../../frontend/admin-web/src/Bookings.jsx) |
| Phí kỳ, chính sách, thỏa thuận | Chưa có các màn tài chính đó. Duyệt hộ và danh mục là phạm vi hiện có. | [Điều hướng Admin](../../frontend/admin-web/src/App.jsx) |
| Lệnh hoàn, lệnh giải ngân, quyết toán, công nợ | Chưa có. Cột thực hoàn sổ cũ chỉ đọc ghi nhận của hộ. | [Sổ tiền](evidence/admin-manual-ledger.png), [API](04_API_INVENTORY.md) |
| Đối soát | Có xem số sổ hộ và chênh demo từng đơn. Chưa có nhập sao kê, matching và chốt đối soát. | [Chi tiết demo](evidence/admin-payment.png) |
| Tranh chấp và bằng chứng | Có trang Phản ánh, đọc/giải quyết văn bản. Chưa có gắn bộ bằng chứng với nghĩa vụ tiền hoặc khóa lệnh chi. | [Phản ánh Admin](evidence/admin-complaints.png), [Complaints.jsx](../../frontend/admin-web/src/Complaints.jsx) |

## Đối chiếu ảnh và API

`DC-000001` trên ảnh khách, hộ và Admin có cùng tổng 400.000 đ và trạng thái Đã xác nhận. Admin hiển thị ba dòng mô phỏng 50.000, 70.000, 280.000 đ. Sổ tiền hộ/Admin có thể trống trong cùng schema vì giao dịch mô phỏng được lưu ở hai bảng riêng. Báo cáo hộ ảnh chụp hai đơn tổng 800.000 đ và thực thu thủ công 0 đ thể hiện sự phân biệt này; số tiền mô phỏng không được tính vào thu hộ.

[Log kiểm giao diện](evidence/browser-review-final.log) · [Bản chiếu API](evidence/booking-projections.json) · [Đối chiếu DB](evidence/database-review.json).

### Ảnh luồng ghi sổ hộ

Một schema riêng ở 5019 chứa đơn đã dời lịch rồi hủy, khoản cọc và hoàn ghi tay 120.000 đ, cùng phản ánh đã giải quyết. Hai schema đều có mã `DC-000001` từ bộ đếm riêng. Ảnh mang tiền tố `legacy-` dùng bản UI đang chạy và proxy Playwright chỉ trỏ API về 5019. [Luồng và đối chiếu](05_FINANCIAL_WORKFLOWS.md#luồng-cũ-chạy-riêng-ở-5019).

| Vai | Ảnh bằng chứng |
|---|---|
| Khách | [Đơn đã hủy và sổ hộ](evidence/legacy-guest-payment.png) · [Lịch sử chuyến đi](evidence/legacy-guest-activity.png) |
| Hộ | [Chi tiết đơn và khoản hoàn](evidence/legacy-host-payment.png) · [Báo cáo thu chi](evidence/legacy-host-finance-report.png) |
| Admin | [Chi tiết đơn](evidence/legacy-admin-payment.png) · [Sổ các dòng thu/hoàn](evidence/legacy-admin-manual-ledger.png) · [Phản ánh đã xử lý](evidence/legacy-admin-complaints.png) |
