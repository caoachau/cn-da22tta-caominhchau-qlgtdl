# Ma trận trạng thái liên vai V2

Một ID mở cùng bản ghi và snapshot qua Tổng quan, Lịch, Đơn, Tin nhắn, Thông báo. Mã DC để nhìn và tìm. Các trục lấy riêng từ `booking.status/displayStatus`, `paymentStage/payment`, `fulfillment.stage/actions`, change/cancel requests, quyền và `outbound`. Dùng serverNow cho thời hạn.

| Trạng thái hoặc tổ hợp | Khách thấy trước | Hộ thấy trước | Quyền, hậu quả và kết quả |
|---|---|---|---|
| Chờ hộ xác nhận còn hạn | Hộ cần trả lời, cam kết chưa xác nhận, hạn giữ | Khách, nhóm dịch vụ, giờ, điểm, khả năng nhận, xác nhận/từ chối | Lệnh ghi theo quyền và expected token. Khi đủ quyền mới cho nhận/từ chối; từ chối có lý do |
| Chờ thanh toán trước | Tổng, đã trả, còn lại, số cần trả đợt này, hạn, hướng dẫn | Đang chờ khách và số còn phải trả, nếu quyền cho phép | Phiên thanh toán theo canApply, mốc riêng của đơn, không suy diễn từ nhãn chờ |
| Chờ thanh toán còn lại | Tổng/đã trả/còn phải, hạn và bước thanh toán | Theo dõi khoản còn lại; xử lý đón khách theo điều kiện | Giữ chính sách BALANCE_EXPIRED và trạng thái thanh toán hiện hành |
| Đã xác nhận, sắp đến | Lịch đã cam kết, điểm hẹn, hạng mục, số khách | Chuẩn bị, địa điểm, giờ đến/ở/trả, trao đổi khi cần | Lịch phục vụ chỉ lấy cam kết phù hợp. Chú ý khách lưu trú qua đêm |
| Đến giờ xác thực | Mã khách đến hoặc điều kiện chưa đạt | Xác thực khách đến, hỗ trợ ngoại lệ | Cửa sổ, thanh toán, trạng thái đơn và quyền kiểm theo `fulfillment.actions` |
| Đang phục vụ/đến trễ | Từng hạng mục và phần đã làm; báo trễ khi có quyền | Đón, xem báo trễ, ghi từng hạng mục | Đang phục vụ giữ dữ liệu từng dòng. Phần khách đã dùng không mất khi điều chỉnh |
| Vắng/cần xác minh | Xem người xử lý và mốc phản hồi | Chỉ ghi vắng, lý do và minh chứng khi đủ điều kiện | Hết ngưỡng chờ mới có quyền. Không xem vắng là đã hoàn hay đã quyết toán |
| Phục vụ một phần | Kết quả đã dùng, phần còn thiếu, yêu cầu hỗ trợ | Ghi đã làm/chưa làm và lý do, lưu từng hạng mục, rà lại kết quả | Kết quả theo item, tiền có nghĩa vụ riêng nếu có |
| Chờ xác nhận kết quả | Thấy từng hạng mục trước nút xác nhận; ai đã xác nhận | Báo kết quả hoặc chờ khách, hiện nhiệm vụ của đúng vai | Khi kết thúc và đủ điều kiện, hai vai có xác nhận riêng. Đang tranh chấp xử lý theo chính sách |
| Hoàn thành | Kết quả và đánh giá, xem chứng từ | Quyền hưởng, chờ quyết toán/giải ngân nếu có | Phục vụ hoàn thành không suy ra đã giải ngân |
| Đổi lịch | Lịch cũ/mới, chênh, hạn, điều kiện áp dụng | Phương án, kiểm lịch và lượt phản hồi | Khi chưa đủ điều kiện, lịch cũ hiện là cam kết. Cập nhật cùng mã, không tạo đơn mới trong luồng đổi |
| Bổ sung | Hạng mục mới, thời gian, giá, tác động, quyết định | Đề xuất hạng mục có lịch, chờ khách và giá | Phụ phí tách khỏi cam kết đang dùng đến khi hợp lệ |
| Chờ hủy | Mốc gửi, chờ hộ xử lý, có thể rút theo quyền | Kiểm cam kết trước khi xác nhận hủy | Chỉ giải phóng theo quy tắc Backend. Đơn chờ duyệt cũng chịu hạn giữ hiện tại |
| Hủy / hết hạn | Lý do, ngày, tra điều kiện / tìm lịch khác | Lịch sử. Xem tác động hoặc sổ tiền ở phần riêng | Không xuất tiến trình đang phục vụ. Không suy ra hoàn từ nhãn đóng đơn |
| Chờ hoàn | Được duyệt, đã hoàn, còn phải hoàn | Xem nghĩa vụ/lệnh/giao dịch theo quyền, nguồn và mốc | Cần số thực từ projection/đối soát, từng vai chỉ thấy trường được phép |
| Đã hoàn | Mốc, số đã hoàn và chứng từ | Xem ghi nhận và ảnh hưởng tới khoản nhận nếu có | Đã hoàn đủ chỉ từ số giao dịch |
| Tranh chấp | Ai đang xử lý, hạn và quyền phản hồi | Căn cứ, phản hồi, theo dõi xử lý | Cấm tự suy ra khoản hoàn hoặc quyền giao dịch khi tranh chấp |
| Hoàn thành đồng thời chờ hoàn một phần | Kết quả phục vụ vẫn thấy cùng bảng tiền hoàn 3 dòng | Xem chứng từ và quyền hưởng theo quyết toán | Giữ hai trục thời gian, không trộn thành một badge duy nhất |

Admin đối chiếu đúng mã, ID, người xử lý và mốc, dùng trang hiện tại. Với trạng thái đồng thời, gọi hành động ưu tiên theo quyền và hạn, các trục còn lại vẫn hiển thị nếu tác động đến quyền lợi.
