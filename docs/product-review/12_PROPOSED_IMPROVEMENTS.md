# 12. Cải tiến đề xuất

Các mục dưới đây là đề xuất để chủ dự án chọn sau rà soát. Mỗi mục có điều kiện chấp nhận có thể kiểm. 

| Ưu tiên | Thay đổi đề xuất | Tiêu chí nghiệm thu đề xuất |
|---|---|---|
| P1 | Cập nhật test Flutter Web để đi qua CTA thật, chọn đúng nhóm chuyến đi và đợi PATCH hồ sơ trước bước tiếp theo. Chia bộ giỏ hỗn hợp thành quote, giữ chỗ và vòng đời. | Dùng đúng điều hướng của người dùng. Đối chiếu mã đơn, dữ liệu API, số booking trước/sau báo giá và trạng thái các vai. |
| P1 | Hiển thị số việc cần xử lý và số chuyến sắp tới ngay trên Chuyến đi. Cho mở thẳng một mã đã biết từ thông báo, giữ bộ lọc sau khi quay lui. | Từ tab đầu có thể mở đơn sắp tới ngay cả khi nhóm mặc định trống. Thông báo đi đúng một mã. |
| P1 | Duy trì một hành động chính theo từng trạng thái chi tiết đơn. Rút gọn dữ liệu tiền và lịch sử vào nhóm có thể mở, giữ mã đơn, bên phục vụ, thời gian, trạng thái ở đầu. | Hai vai nhận ra việc tiếp theo trong vùng nhìn đầu tiên, cả đơn thường, đổi lịch, hủy và tranh chấp. |
| P1 | Nhóm đón khách dùng ngày bắt đầu theo giờ Việt Nam. Nếu cần theo dõi khách đang ở, cung cấp nhóm riêng dùng khoảng giao nhau. | Ngày 15/12, đơn bắt đầu 13/12 và kết thúc 15/12 xuất hiện ở danh sách đang lưu trú, chỉ các đơn bắt đầu 15–16/12 xuất hiện ở nhóm đón khách. |
| P1 | Hộ thấy tiến độ **Điểm phục vụ → Dịch vụ → Lịch → Khách có thể đặt**. Đi từ dịch vụ sang lịch gắn sẵn ngữ cảnh; dịch vụ bị tạm ngưng có nút đọc các đơn đã nhận. | Hộ mới xác định được bước còn thiếu và mở một lịch đúng điểm mà không phải chọn lại dữ liệu đã có. |
| P2 | Chuẩn hóa CTA phòng/hoạt động và nội dung nút xác nhận. Cho trạng thái đã lưu xuất hiện rõ ở bước quay lại hồ sơ. | Người dùng biết bước nào chỉ nhập dữ liệu, bước nào mới giữ chỗ, phân biệt lưu thành công với lỗi. |
| P2 | Liên kết mã đơn Admin sang thanh toán, quyết toán, lệnh chi, tranh chấp và chứng từ. Giữ bộ lọc trước đó khi quay lại. | Đối soát một đơn qua các chứng từ liên quan mà không phải nhập mã nhiều lần. Kiểm toàn bộ dùng Mock. |
| P2 | Bổ sung kiểm thử responsive và trợ năng với thiết bị thật. Ưu tiên khách đặt, hộ xác thực khách đến, đọc báo cáo ở máy nhỏ, lỗi mạng và bàn phím. | Kết quả ghi thiết bị, phiên bản, kích thước, vai và bước bị chặn. Không tính build là đã chạy. |
| P3 | Làm rõ phạm vi sản phẩm địa phương. Xác định chức năng hỏi/mua riêng khi repo mới có catalogue và CTA liên hệ. | Admin, hộ và khách cùng hiểu sản phẩm có thể xem, liên hệ hay đặt; mỗi mức có API và kết quả tương ứng. |
| P3 | Hệ thống hóa cách chụp bằng chứng và lưu số liệu ghép ba vai theo mã đơn. | Ảnh có hash và chỉ mục; JSON có đúng mã/chủ hộ/trạng thái/khoản tiền, không có dữ liệu nhạy cảm. |

Những vấn đề cần quyết định riêng như SePay trực tiếp, Voucher, giá trị khi BALANCE_EXPIRED và biểu phí tiếp tục thuộc phạm vi đã chốt của bàn giao tài chính. [Danh sách hạn chế](10_BUG_AND_GAP_REGISTER.md)
