# Nếp. — Vòng đời dòng tiền và kết quả triển khai

Phạm vi kiểm chứng là MySQL cô lập, Flutter Web và React Admin. Adapter Production được kiểm thử bằng dữ liệu ngân hàng kiểm soát. Database chính, giao dịch đã ghi nhận, biểu phí và điều kiện hợp tác hiện hành vẫn được bảo toàn.

## Ma trận liên vai theo mục 27

| Nghiệp vụ | Khởi tạo, bên trả → bên nhận | Màn hình và API | Điều kiện, quyền, ảnh hưởng và xử lý lỗi | Kết quả |
| --- | --- | --- | --- | --- |
| Hợp tác và phí kỳ | Hộ chấp thuận, hộ → Nếp | Hợp tác và gia hạn, `/households/me/cooperation/*`, Admin Hợp tác | Hộ và hồ sơ đúng quyền. Phiên bản điều khoản và thời hạn được lưu cùng hóa đơn. Thu phí kỳ và phí dịch vụ có sổ riêng. Trạng thái hết hạn ảnh hưởng khả năng nhận đơn mới theo chính sách. Khoản giải ngân của đơn cũ vẫn có thể xử lý. | Đã bổ sung nhắc khi còn 7 ngày hoặc đã hết hạn, chống lặp theo hộ và mốc gia hạn. Chưa thử toàn bộ nhánh chấm dứt hợp tác trên giao diện. |
| Tài khoản nhận tiền | Hộ gửi hồ sơ, Admin xác minh, không phát sinh tiền | Tài khoản nhận tiền, Admin Hợp tác, `/admin/cooperation/payout-verifications`, `*/verify-payout`, `*/payout-supplement` | Chủ hộ cập nhật, Admin xác minh đúng phiên bản hoặc yêu cầu bổ sung có lý do. Nộp lại tăng phiên bản. Tài khoản đã lập trên lệnh không đổi. Thông báo dùng khóa theo hộ, phiên bản và sự kiện. Bộ đếm hồ sơ tách riêng số thông báo chưa đọc. | Đã triển khai. |
| Thu trực tiếp | Hộ ghi, khách → hộ, dù nguồn đơn là Qua Nếp hay Hộ tự ghi | Chi tiết đơn, Sổ tiền, Khách chưa trả đủ, `*/financial-entries`, `/households/me/workspace/receivables` | Khách trả thực tế, có thể trả nhiều lần. Mỗi lần là một bản ghi. Hoàn thành vẫn có thể còn thiếu tiền. Dùng khóa chống gửi lặp, giới hạn tổng tiền và kiểm tra mã chuyển khoản trùng. Sửa sai bằng bản ghi đảo. Ảnh riêng tư theo giao dịch, tách khỏi xác thực ngân hàng. | Đã triển khai. Danh sách gọi hoặc nhắn tin khi dữ liệu liên hệ tương ứng tồn tại. |
| VietQR | Khách đặt, khách → tài khoản nền tảng | Chi tiết đơn và thanh toán, `/admin/finance/receipts`, SePay polling/webhook | Kiểm tra tài khoản, mã, chiều giao dịch, số tiền và thời điểm ngân hàng. Khi báo chậm, chỉ xác nhận nếu giữ chỗ còn an toàn hoặc lần kiểm tra lại đủ điều kiện dưới khóa. Chỗ đã giải phóng thì đưa tiền vào đối soát, không phục hồi đơn. ID giao dịch chống ghi lặp. | Đã sửa FIN-01. Nội dung QR, đồng hồ riêng và tải trạng thái nền dùng lại luồng hiện có. |
| Giao dịch chưa khớp | Worker ghi theo dữ liệu ngân hàng; Admin kiểm tra | Giao dịch tiền vào, `/admin/finance/reconcile`, xử lý khoản chưa phân bổ `*/fulfillment/unallocated-refund` khi khớp đơn | Giao dịch chưa khớp có sổ riêng, hiển thị trong báo cáo tiền ngân hàng. Việc phân bổ lại tự động giới hạn ở mã xác minh từ nhà cung cấp. Hoàn về người trả chưa xác định phải có căn cứ và quyền thích hợp. | Đã bổ sung báo cáo, thông báo cho Admin, xem đơn và nhật ký kiểm tra `GET/POST /admin/finance/receipts/{receiptId}/notes`. Ghi chú lưu người, thời gian và số tiền chưa phân bổ, chống gửi lặp, không xác nhận tiền. Chưa có quy trình gán hoặc hoàn khoản chưa xác định được đơn bằng chứng cứ thủ công. |
| Hoàn trực tiếp | Hộ ghi, hộ → khách | Chi tiết đơn và lịch sử. Cùng API thu tiền, dùng loại thỏa thuận hoàn và thực hoàn riêng | Khoản hẹn hoàn không tăng tiền đã trả. Có thể hoàn nhiều lần trong giới hạn, có ảnh minh chứng và bản ghi đảo nếu ghi nhầm. | Đã tái sử dụng và nối ảnh. |
| Hủy, không đến, phục vụ một phần | Khách hoặc hộ thực hiện, Admin xử lý khi cần | Chi tiết đơn, Xác minh và Tranh chấp, `*/fulfillment/*`, hủy và quyết toán | Các kết quả áp dụng chính sách snapshot. Điều chỉnh và phục vụ một phần đi qua quyết toán theo hạng mục. Thời điểm kết thúc lịch không tự xác nhận đã phục vụ. Tranh chấp khóa tiền bằng sổ hiện có. | Tái sử dụng. Chưa nghiệm thu UI từng nguyên nhân hủy trong đợt này. |
| Hoàn qua Nếp | Admin lập và đối soát, Nếp → khách | Chi tiết hoàn, tài khoản nhận hoàn và lệnh chi, `/admin/finance/outbound-orders` | Xác minh người nhận, khoản hoàn đủ nguồn, bằng chứng ngân hàng và dấu vết lệnh. Đã hoàn chỉ sau đối soát. | Giữ luồng hiện có, sửa nhãn tiền thật và mô phỏng, rút gọn tiến trình bên khách. |
| Hoàn sau quyết toán, công nợ | Admin xử lý, bên chịu trách nhiệm theo quyết định đã duyệt | Tranh chấp, Công nợ, lệnh hoàn và quyết toán | Mock đã có điều chỉnh phí, vốn dự phòng và bù trừ với chấp thuận. Production chặn rõ quyết định hoàn sau quyết toán khi chưa có chính sách nguồn tiền và công nợ, tránh đóng tranh chấp với khoản hoàn bằng 0. | FIN-02 được chặn an toàn. Cần quyết định chính sách trước khi mở nghiệp vụ Production. |
| Điều chỉnh hoặc phát sinh | Hộ đề xuất, khách duyệt, người trả tùy khoản chênh | Chi tiết đơn, đề xuất điều chỉnh, yêu cầu bổ sung, thanh toán chênh lệch | Giữ giá đã chốt, kiểm sức chứa, áp phương án sau khi đủ điều kiện và không sửa số dư bằng thao tác ghi thu. Nếu giá giảm thì ghi nghĩa vụ hoàn theo đường hiện hành. | Tái sử dụng nghiệp vụ. Đã tự tính lại báo giá khi hộ thay đổi lựa chọn và cho khách duyệt đúng phiên bản trong chi tiết đơn. Đơn thu trực tiếp vẫn chặn khi giá mới thấp hơn tổng đã ghi thu. Hộ phải xử lý qua nghiệp vụ phù hợp, không sửa số dư. |
| Quyết toán | Admin chốt, không thực hiện chuyển ngân hàng | Admin Quyết toán, `/admin/finance/settlements`, `/admin/bookings/{bookingId}/settlement` | Kiểm tra kết quả, snapshot, phiên bản, tranh chấp và số tiền. Giao dịch thuộc nền tảng phải đi theo ledger cùng nguồn. Khoản trực tiếp do hộ ghi không đi vào giải ngân. | Có chọn và chốt nhiều đơn đã có đủ kết quả. Đơn phục vụ một phần cần Admin xem chi tiết và nhập căn cứ. |
| Tổng hợp kỳ và chuyển tiền | Scheduler nhắc kỳ, Admin lập lệnh, Nếp → hộ sau thao tác ngân hàng | Admin Giải ngân, `/admin/finance/payout-overview`, `PUT /admin/finance/payout-schedule`, Flutter Tiền Nếp chuyển | Lịch tuần theo giờ Việt Nam lưu có người thao tác và lịch sử. Nhắc kỳ không tự lập lệnh. Chạy lại dùng khóa theo nguồn và kỳ. Khoản chưa xử lý vẫn được tính kỳ sau. Lập lệnh theo hộ kiểm lại số tiền, phiên bản người nhận, tranh chấp và số dư. Một lệnh tối đa 20 đơn, hộ nhiều đơn chia nhiều lệnh. Khi kết quả ngân hàng chưa rõ, số tiền vẫn dành và không được chuyển lại. | Đã triển khai bảng kê, xem trước, lập nhiều lệnh và kiểm tra đồng thời. Không dùng kỳ tuần để dời hạn xử lý 2 ngày làm việc. |
| Báo cáo và đối soát | Admin và hộ xem, không phát sinh chuyển tiền | Tổng quan tài chính, Báo cáo doanh thu, `/admin/finance/report`, `/households/me/workspace/report` | Giữ tiền vào ngân hàng, tiền chưa khớp, giá trị dịch vụ, doanh thu phí và tiền thực nhận là các số riêng. Khoản phải thu và khả năng nhận tiền là số dư hiện tại. Không còn quản lý khoản chi nội bộ trong giao diện hộ. Lịch sử dữ liệu và chi phí vận hành Admin giữ nguyên. | Đã sửa FIN-04. Có bảng đối chiếu lũy kế tiền vào và lệnh chi đã hoàn tất khi xem toàn nguồn. Chưa đối chiếu với sao kê ngân hàng thực. |

## Những thay đổi ảnh hưởng đến tính an toàn

- **FIN-01.** Worker trước đây luôn dùng hạn tại thời điểm xử lý và có thể loại khoản chuyển đúng giờ. Nay sử dụng thời điểm ngân hàng, kiểm tra đủ tiền và kiểm tra lại sức chứa, khung giờ và cấp phát tài nguyên dưới khóa trước khi xác nhận khoản đến muộn. Khoản hết chỗ, đã giải phóng hoặc đến thực sự muộn được đưa vào ngoại lệ.
- **FIN-02.** Với Production, nút quyết định hoàn sau quyết toán bị chặn bằng lỗi có hướng dẫn rõ. Việc ghi nhận công nợ Production, ứng tiền hoàn và bù trừ vào kỳ sau cần chủ dự án chốt nguồn vốn và thẩm quyền.
- **FIN-03.** Lập lệnh với số tiền và phiên bản người nhận đã xem. Kết quả không rõ vẫn giữ tiền. Tiến trình bảo trì kiểm tra phiên xử lý đã hết hạn để đưa lệnh sang đối soát. Giao diện ghi đúng trạng thái đối soát thật hoặc mô phỏng.
- **FIN-04.** Báo cáo hộ sử dụng nguồn của adapter được cấu hình. Lịch sử thu trực tiếp, các khoản nợ và chi trả qua Nếp được tính riêng. Báo cáo Admin có tổng tiền ngân hàng và tiền chưa khớp.
- **FIN-05.** Kiểm tra khả năng schema lúc khởi động. Database 022 vẫn đọc danh sách đơn, nội dung sản phẩm dạng giới thiệu và báo cáo tài chính. Luồng mua sản phẩm cần schema hỗ trợ mới tiếp tục theo cấu hình sẵn có.

## Biên bản kiểm thử

| Ca mục 24 | Minh chứng và trạng thái |
| --- | --- |
| 1–4. VietQR, thiếu, thừa, trùng, sai mã, đúng hạn đồng bộ chậm, đến sau hạn | Có hồi quy mã VietQR và đối soát mô phỏng hợp đồng Production. Ca mới kiểm chứng nhận muộn khi còn khả dụng, giữ trạng thái đã hết hạn khi chỗ đã giải phóng và bỏ qua giao dịch lặp. Chưa chuyển tiền thật hoặc quét bằng app ngân hàng. |
| 5–9. Thu 50.000đ + 300.000đ, hoàn thành, thu nốt, sửa sai và ảnh | MySQL cô lập kiểm 50.000đ còn thiếu, hoàn thành và thu nốt. Kiểm mã giao dịch trùng, ảnh riêng tư, quyền Admin và người ngoài bị từ chối. Kiểm thử widget xác minh điều hướng danh sách và hiển thị tổng tiền. |
| 10–12. Hoàn nhiều lần, qua Nếp và sau giải ngân | Luồng trực tiếp, Mock và đối soát hoàn theo hợp đồng Production được kiểm bằng fixture. Hoàn Production sau quyết toán bị chặn theo mục FIN-02. |
| 13–14. Tài khoản và thông báo xác minh | Ca tích hợp gửi thông tin, yêu cầu bổ sung, gửi lại đúng phiên bản và xác minh. Đọc thông báo dùng trạng thái độc lập với hàng chờ xác minh. |
| 15–21. Quyết toán, kỳ tuần, hàng loạt, xác minh người nhận, chống trùng, chưa rõ chuyển tiền và đối soát | Ca tích hợp đối chiếu 400.000đ, phí 12.000đ, hộ nhận 388.000đ. Kiểm không tự lập lệnh, nhắc một lần, số tiền thay đổi buộc xem lại, và bằng chứng ghi sai số tiền bị từ chối. Chưa nghiệm thu thao tác lập nhiều lệnh chuyển tiền trên ngân hàng thực. |
| 22–23. Tranh chấp và thay đổi giá trị | Giữ các ca tích hợp có sẵn. Chưa nghiệm thu lại toàn bộ hành trình trên UI. |
| 24–25. Báo cáo và khoản chi nội bộ | Có kiểm thử nguồn tiền, quyền đọc, khoản đã nhận và bỏ lối ghi khoản chi khỏi Flutter. Dữ liệu lịch sử còn truy vấn được theo API cũ. Có ca tạo schema 022 cô lập. |

Đợt này không thay đổi chính sách giao dịch thật. Các ảnh giao diện và nhật ký thực thi được lưu dưới `.cache/finance-upgrade-evidence/` và `.cache/finance-upgrade-*.log`.

## Màn hình và mã nguồn

| Vai trò | Màn hình | Mô-đun chính |
| --- | --- | --- |
| Hộ dân | Sổ tiền, Khách chưa trả đủ, Tiền Nếp chuyển, Lịch sử giao dịch, Báo cáo doanh thu, Chi tiết đơn, Tài khoản nhận tiền | `host_money.dart`, `host_business.dart`, `bookings.dart`, `host_cooperation.dart`, API `households/me/workspace` |
| Khách du lịch | Chi tiết đơn, chứng từ thu trực tiếp, tiến độ hoàn qua Nếp, thanh toán VietQR | `bookings.dart`, `booking_outbound.dart`, `bookings/service.js`, `finance/payments.js` |
| Admin | Giải ngân, xem lại người nhận và khoản quyết toán, chốt theo nhóm, tài khoản cần xác minh, thông báo, báo cáo và chi tiết đơn | `OutboundFinance.jsx`, `FinancePages.jsx`, `FinanceDashboard.jsx`, `Bookings.jsx`, `finance/outbound-orders.js`, `finance/cooperation.js`, `finance/reporting.js` |

## Minh chứng trình duyệt

- Sổ tiền trước khi sửa dùng ảnh `.cache/nep-showcase/2026-12-28/screens/host-so-tien.png`. Sổ tiền sau khi sửa được chụp tại 320, 360, 390 và 430 px.
- Admin đã chọn khoản của Nhà vườn Cô Sáu, xem lại người nhận, lập lệnh 310.400đ, nhận xử lý, ghi chuyển mô phỏng và chốt đối soát từ giao diện tại cổng 5193. Ảnh `admin-payout-reconciled-mock.png` hiện chi tiết lệnh, đúng mã đơn và số tiền.
- Khách đã mở Chuyến đi và chi tiết DC-000024, giá trị 320.000đ. Bên hộ đã mở dòng chi tiết trong Tiền Nếp chuyển, cùng đơn 320.000đ trừ 9.600đ phí, thực nhận 310.400đ. Admin tìm đúng lệnh đã đối soát theo mã đơn. Ảnh `customer-trips.png`, `customer-booking-detail.png`, `host-payout-history-mock.png` và `admin-payout-filtered.png`.

## Điều kiện còn mở

- Cần quyết định nguồn chi, bên chịu trách nhiệm và thẩm quyền duyệt bù trừ cho khoản hoàn Production sau quyết toán.
- Cần quy trình và chứng cứ xác minh người trả đối với hoàn khoản tiền vào chưa xác định được đơn. Hệ thống hiện đưa khoản này vào danh sách đối soát và báo cáo riêng.
- Chưa đối chiếu lũy kế với sao kê ngân hàng, chưa nghiệm thu UI xuyên suốt các nhánh điều chỉnh, tranh chấp, chấm dứt hợp tác và hoàn tiền. Chưa có thử nghiệm gián đoạn máy chủ trong khi ghi lệnh ngân hàng.
- Web trên dữ liệu cô lập dùng đúng mã nguồn ứng dụng tại cổng 5191, 5197 và 5193. Các cổng đang phục vụ dữ liệu nghiệp vụ không được chuyển sang fixture kiểm thử.

## Đối chứng từng kịch bản mục 24

Các số thứ tự R15 là vị trí kiểm thử trong `.cache/finance-upgrade-focused-r15.log`. Dữ liệu được tạo trên cơ sở dữ liệu kiểm thử cô lập. Kiểm thử tích hợp sử dụng cả API và lời gọi trực tiếp tới dịch vụ. Nội dung đối soát Production trong kiểm thử là dữ liệu kiểm soát, không phải sao kê thật.

| Ca | Đối chứng | Phạm vi và phần chưa đạt |
| --- | --- | --- |
| 01 | R15 số 17, Backend Unit số 145 | PASS hợp đồng VietQR và ghi nhận đủ tiền một lần. Chưa quét trên thiết bị. |
| 02 | R15 số 2, 8, 17, toàn bộ MySQL số 26 | PASS thiếu, thừa, trùng và xác thực thông báo. Khoản chưa có mã xác minh vẫn phải kiểm tra. |
| 03 | R15 số 1 | PASS nhận tiền đúng hạn và xử lý trễ sau khi kiểm tra lại chỗ. |
| 04 | R16 số 1 | PASS đơn đã giải phóng chỗ giữ trạng thái hết hạn. Ghi căn cứ không đổi số tiền, chống gửi lặp và từ chối khách hoặc hộ truy cập. |
| 05 | R15 số 5 và Flutter Web DC-000035 | PASS 400.000đ trừ 50.000đ chuyển khoản trực tiếp và 300.000đ tiền mặt, còn 50.000đ. |
| 06 | R15 số 5 và Flutter Web DC-000035 | PASS hoàn thành vẫn còn phải thu 50.000đ. |
| 07 | R15 số 5 và Flutter Web DC-000035 | PASS ghi nốt sau hoàn thành. Ba dòng thu, còn phải thu 0đ. |
| 08 | R15 số 9, 10 và Flutter Web DC-000035 | PASS đảo lần thu 50.000đ cuối và ghi lại bằng chuyển khoản trên cùng đơn. Lịch sử giữ giao dịch gốc, lý do và dòng đảo. |
| 09 | R15 số 5 và Flutter Web DC-000035 | PASS đính kèm ảnh thử, mở ảnh từ lịch sử, kiểm quyền trên API. Ảnh là ảnh đơn mẫu, chỉ dùng để kiểm tra truyền và lưu ảnh. Chưa thử camera điện thoại. |
| 10 | R15 số 9, 10 và Flutter Web DC-000035 | PASS hẹn hoàn 50.000đ, hoàn 20.000đ rồi 30.000đ. Tổng còn giữ 350.000đ. |
| 11 | R15 số 3, 6, 12 | PASS ghi nghĩa vụ và kiểm tra lệnh bằng dữ liệu kiểm soát. Ảnh hàng chờ chỉ xác nhận truy cập màn hình. |
| 12 | R15 số 12, 16 | PASS Mock có điều chỉnh sau giải ngân. BLOCKED Production do nguồn hoàn và quyền bù trừ chưa được phê duyệt. |
| 13 | R15 số 3 | PASS nộp, yêu cầu bổ sung và xác minh tài khoản theo phiên bản trong dữ liệu thử. |
| 14 | R15 số 3 và trang tổng quan Admin | Có kiểm tra hàng đợi và thông báo. Chưa thao tác nộp lại đồng thời ở hai phiên trình duyệt. |
| 15 | R15 số 3, 6, 14 | PASS trạng thái hoàn thành, trường hợp phục vụ một phần, quyết toán 400.000đ trừ phí 12.000đ. |
| 16 | R15 số 3 | PASS nhắc đúng kỳ và không lặp. Chưa giả lập ngừng máy dài ngày. |
| 17 | Admin và hai tài khoản hộ, R19 | PASS ba đơn của hai hộ, hai lệnh. Chia 21 đơn và giới hạn tổng tiền kiểm tra bằng React Unit. |
| 18 | R15 số 3 | PASS chặn khi chưa xác minh và kiểm tra lại điều kiện trước khi lập lệnh. |
| 19 | R15 số 3, 12 và R19, Chrome | PASS khi mất phản hồi lập lệnh, kiểm lại số tiền và phiên bản từng quyết toán, kể cả khi tổng lệnh không đổi. |
| 20 | R15 số 12 | Đã kiểm soát trạng thái lệnh và giữ khoản dành trong Mock. Chưa thử mất phản hồi từ ngân hàng thật. |
| 21 | DC-000024, DC-000032–34 | PASS đối soát, mở thông báo nhiều đơn, lịch sử và chứng từ theo đơn trên trình duyệt, chế độ Mock. |
| 22 | R15 số 6 | PASS khóa 400.000đ, giải tỏa 310.000đ và ghi nghĩa vụ hoàn 90.000đ. Admin thấy vai trò, căn cứ, phản hồi và người xử lý. |
| 23 | R15 số 4 và 13, Flutter Test | PASS giữ hạng mục cũ cho đến khi trả đủ phần tăng, xử lý giảm và từ chối. Widget xác nhận đúng phiên bản từ chi tiết. Chưa nghiệm thu trọn luồng ba giao diện. |
| 24 | R15 số 15, R16 số 2, ảnh ba vai trò | PASS đối chiếu mẫu DC-000024 và số liệu kỳ trong dữ liệu Mock. |
| 25 | Flutter Test và Sổ tiền | PASS bỏ lối ghi chi nội bộ. Vẫn có dữ liệu lịch sử và chi phí vận hành của Admin. |

## Kiểm tra bổ sung trên giao diện chính với dữ liệu cô lập

### Quyết toán và lập lệnh cho hai hộ

Lỗi HTTP 500 khi chốt một lệnh gồm nhiều đơn được tái hiện trong `finance-upgrade-multi-before2.log`. Hàm ghi sự kiện gửi cùng một khóa thông báo nhiều lần cho một người nhận, vi phạm ràng buộc duy nhất trong MySQL. Đã chuyển sang một thông báo cho mỗi lệnh và mỗi người nhận, giữ cập nhật trạng thái cho tất cả đơn. Thông báo lệnh nhiều đơn dẫn đến đúng bảng kê của hộ.

API chuẩn bị đơn và kết quả phục vụ trong dữ liệu Mock. Trên Chrome, Admin chọn ba đơn, chốt quyết toán, xem từng khoản, lập lệnh, nhận xử lý, ghi chuyển mô phỏng và đối soát. Trình duyệt bỏ phản hồi của yêu cầu lập lệnh đầu tiên sau khi máy chủ đã xử lý. Lệnh còn lại vẫn được lập. Thao tác gửi lại dùng nguyên mã yêu cầu và trả về lệnh ban đầu với `replayed=true`. Không gửi lại giao dịch ngân hàng.

| Lượt mới nhất | Đơn | Giá trị | Phí | Số tiền lệnh | Kết quả |
| --- | --- | ---: | ---: | ---: | --- |
| Bếp quê Út Hương | DC-000032, DC-000033 | 580.000đ | 17.400đ | 562.600đ | Lệnh 6, mỗi đơn 281.300đ, gửi lại nhận đúng ID 6 |
| Nhà vườn Năm Phúc | DC-000034 | 310.000đ | 9.300đ | 300.700đ | Lệnh 7, đối soát thành công |
| Tổng | 3 đơn | 890.000đ | 26.700đ | 863.300đ | 2 lệnh Mock |

Trước đó đã thử cùng số tiền trên ba đơn khác DC-000026, DC-000030 và DC-000031, lệnh 4 và 5. Hai lượt là hai bộ đơn độc lập. Bảng đối chiếu sau cả hai lượt có đầu kỳ 0đ, vào 5.173.000đ, giải ngân 2.318.300đ, hoàn 190.000đ, cuối kỳ 2.664.700đ, chênh lệch với sổ chi 0đ. Đây là đối chiếu nội bộ của nguồn Mock.

React gửi thêm `expectedLines` gồm mã đơn, mã quyết toán và số tiền từng dòng. Backend kiểm tra trong transaction, từ chối khi tráo quyết toán hoặc phân bổ sai kể cả tổng lệnh bằng nhau. Tương thích các lệnh cũ không có trường này. Chia lệnh ở giới hạn 20 đơn hoặc giới hạn tiền của API. Không có migration.

Ảnh và dữ liệu trong `.cache/finance-upgrade-evidence/` gồm `admin-batch2-preview.png`, `admin-batch2-lost-response.png`, `admin-batch2-retried.png`, `batch2-orders.json`, `admin-batch2-paid-6.png`, `admin-batch2-paid-7.png`, `host-batch2-notice.png`, `host-batch2-ut-huong.png`, `host-batch2-doc-ut-huong.png`, `host-batch2-doc-nam-phuc.png` và `admin-after-batch.png`. Chứng từ hai hộ trả HTTP 200, khớp mã lệnh và thời điểm đối soát.

### Thu trực tiếp, sửa sai và hoàn nhiều lần

Đơn DC-000035 được chuẩn bị qua API trên MySQL cô lập. Các bước sau thực hiện bằng Flutter Web. API đọc lại số tiền sau thao tác. Hộ thu 50.000đ chuyển khoản có ảnh và 300.000đ tiền mặt. Sau khi xác nhận hoàn thành, vẫn còn phải thu 50.000đ. Hộ thu nốt 50.000đ rồi sửa hình thức ghi nhầm bằng dòng đảo có lý do và ghi lại với mã chuyển khoản thử. Số phải thu trở về 0đ. Hộ thỏa thuận hoàn 50.000đ, ghi thực hoàn lần lượt 20.000đ và 30.000đ. Số còn phải hoàn giảm từ 50.000đ xuống 30.000đ rồi 0đ. Dòng tiền trực tiếp không tạo lệnh giải ngân.

Ảnh gồm `cash-proof-form.png`, `cash-completed-unpaid.png`, `cash-due-0.png`, `cash-proof-read.png`, `cash-reversal-check.png`, `cash-ref-input.png`, `cash-history-corrected.png` và `cash-refund-0.png` đến `cash-refund-2.png`. Kết quả sau chỉnh bố cục trong `cash-final-balance.png`, `cash-ledger-320.png`, `cash-ledger-360.png`, `cash-ledger-390.png`, `cash-ledger-430.png`.

Lịch sử giao dịch từng chỉ tra dòng đảo trên trang đang xem. API sổ tiền của hộ và Admin nay truy vấn trạng thái theo ID giao dịch gốc trên toàn đơn, trả tên người ghi và tên khách. Đã sửa việc giá trị chuỗi 0 từ MySQL bị hiểu là đã đảo. Kiểm tra trực tiếp tám bản ghi của DC-000035, chỉ giao dịch gốc có dòng đảo được đánh dấu. Hai khoản hoàn hiển thị dấu trừ, khoản hẹn hoàn không mang dấu trừ. Ở chiều rộng 320 px số tiền dài được phép xuống dòng riêng.

## Nhật ký nghiệm thu kỹ thuật

- Backend Unit đạt 159/159 và React đạt 17/17, gồm kiểm tra biên dịch các trang tài chính JSX bằng Vite và phân nhóm lệnh chi trong `payout-batch.test.js`. Nhật ký `finance-upgrade-unit-r23.log`, `finance-upgrade-admin-r19.log`.
- Flutter đạt 32/32 trong `host_phase3_test.dart` và `bookings_test.dart`, nhật ký `finance-upgrade-flutter-r21.log`. Đã biên dịch Flutter Web Debug hai vai trò. Lượt cuối kiểm tra sổ tiền và chứng từ bằng bản Debug hộ. Chưa thử thiết bị Android hoặc iOS.
- MySQL cô lập R15 đạt 20/20. Sau khi bổ sung nhật ký đối chiếu, R16 chạy lại 2 ca đạt 2/2 trong `finance-upgrade-notes-r16.log`. Hai ca này trùng phạm vi R15, không cộng dồn.
- R19 đạt 5/5 trong `finance-upgrade-outbound-r19.log` gồm cả kiểm tra đúng hạn, xác minh tiền ra, đối soát nhiều đơn, bảo vệ khoản đang tranh chấp và báo cáo. R23 đạt 3/3 trong `finance-upgrade-cash-r23.log` gồm phân trang giao dịch đảo, đối soát nhiều đơn và báo cáo. Các lượt có ca lặp, không cộng dồn. Giữ log lỗi HTTP 500 ban đầu, xung đột thời điểm chính sách của fixture R17 và lỗi truyền query vào bộ kiểm tra OpenAPI R21. Hai lỗi kịch bản được sửa trong `backend/test/integration/bookings.test.js`.
- Lượt toàn dự án trước các chỉnh sửa cuối đạt 260/283, còn 23 lỗi. Nhóm kiểm duyệt và công bố gồm catalog 7, households 2, rooms 6, services 6. Có ca mong đợi 404 nhưng nhận 200 sau khi hộ tự công khai. Hai ca dữ liệu đang so sánh cấu trúc và tên migration cũ với 023. Giữ log `finance-upgrade-integration-r3.log` và các lần chạy thất bại trước đó. Chưa điều chỉnh tiêu chí của các ca này.
- Chrome với 14 điểm kiểm tra giao diện trong `.cache/finance-upgrade-evidence/results.json`. Bao gồm 4 độ rộng Sổ tiền, danh sách còn phải thu, chi tiết ghi nhận, bảng kê hộ, danh sách và chi tiết khách, Dashboard Admin, đối chiếu dòng tiền, lệnh đã lọc, hàng chờ hoàn và nhật ký khoản thu. Đây là các điểm kiểm tra màn hình, không phải 14 hành trình từ đầu đến cuối.
- Mẫu thu trực tiếp DC-000015 có tổng 190.000đ. Trong các lần thao tác trên dữ liệu thử, hộ ghi thêm 3 khoản riêng, mỗi khoản 1.000đ. Tổng đã thu đổi từ 57.000đ sang 60.000đ, còn phải thu 130.000đ. Lượt r8 lưu thành công HTTP 201 nhưng gặp lỗi khi quay lại. Đã sửa callback cập nhật trạng thái và kiểm tra đọc lại chi tiết, quay về danh sách còn thiếu, sau đó mở lịch sử giải ngân.
- Đối chiếu tháng tại Admin trong `admin-reconciliation.png` có lũy kế đầu kỳ 0đ, tiền vào 3.703.000đ, lệnh chi hoàn tất 781.700đ, cuối kỳ 2.921.300đ. Sổ chi gồm hoàn 190.000đ và giải ngân 591.700đ nên chênh lệch 0đ. Phạm vi này chỉ xét nguồn thanh toán đã chọn, loại trừ thu tại hộ và chi phí vận hành. Số tiền vào tính theo thời điểm ngân hàng, tiền ra tính theo thời điểm hoàn tất đối soát lệnh. Không cộng các bút toán chuyển nội bộ.
- Nhật ký đối chiếu cho phép Admin có quyền ghi căn cứ kiểm tra, không cấp quyền tự đổi chủ sở hữu tiền. Thông báo giao dịch bất thường dẫn đến danh sách cần đối soát. Thông báo xác minh, tranh chấp, hoàn thành và kỳ chi dẫn đến hàng đợi hoặc đơn cần xử lý. Trên đơn, khách xem phương án đang có hiệu lực và trả lời tại chỗ. Các tệp bổ sung gồm `proposals.dart`, `customers/proposals.js`, `FinanceConsole.jsx`, `BookingFulfillment.jsx`, `finance/fulfillment.js` và `finance/report-repository.js`.

