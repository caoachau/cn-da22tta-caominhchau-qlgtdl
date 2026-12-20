# Kịch bản và mức sẵn sàng trình diễn

| Kịch bản | Dữ liệu đã phát hiện | Mức trình diễn |
|---|---|---|
| Khám phá, lọc phòng, xem hồ sơ hộ và điểm | 4 phòng và 9 điểm hiện công khai, 5 hồ sơ | Có dữ liệu, đã chụp màn hình tìm theo Ven Gió |
| Đặt phòng + ăn + trải nghiệm | Seed 4 nhóm đơn hỗn hợp và nhiều dòng item | Có bản ghi và khả dụng trong phạm vi thời gian; kiểm lại slot theo ngày thử |
| Ăn MENU đối chiếu HOST_CHOICE | 2 offer MENU, 2 HOST_CHOICE, 4 món | Có thể diễn hai luồng, ghi chú dị ứng là trường booking |
| Gói trọn buổi | 4 FIXED_PACKAGE | Có offer, thời lượng và lịch; giải thích phần bao gồm là mô tả gói |
| Hai hộ trong giỏ | Có nhiều hộ và dịch vụ, ảnh E2E từ Task 1 | Có thể diễn; gộp trong giỏ rồi gửi từng hộ |
| Hộ mới, chưa có lịch, lịch ngoài 30 ngày | 1 hộ mới và 3 dịch vụ probe; có 1 slot ngoài 30 ngày | Có dữ liệu, giữ phân biệt với bộ NepQuality gốc |
| Hộ ghi đơn trực tiếp và xem tiền hai nguồn | 1 đơn OFFLINE, 1 receipt trực tiếp, 9 receipt Mock | Có dữ liệu để đối chiếu nguồn; ảnh tài chính Task 1 dùng bộ fixture đã đánh dấu |
| Từ chối, hết hạn, hủy và chờ xử lý hủy | Có REJECTED, EXPIRED, CANCELLED và yêu cầu hủy đang mở | Dùng để quan sát; trạng thái phụ thuộc thời gian giữ chỗ |
| Khách đến, ghi kết quả, đổi lịch | Có code hỗ trợ, ảnh Task 1 và fixture E2E; snapshot hiện không có event kết quả/điều chỉnh | Chưa đủ trạng thái trong bộ demo hiện tại; có thể dựng nhánh API Mock ở vòng được duyệt |
| Đánh giá và phản hồi đã duyệt | 0 review trong snapshot; có kiểm duyệt khách/hộ qua suite | Chưa có nội dung để trình diễn hiện tại |
| Banner hoặc bài viết có nội dung | 0 bản ghi | Chỉ chụp trạng thái trống hoặc banner mặc định, chưa có nội dung biên tập |
| Lịch chặn, đồ dùng, biên bản bàn giao | 0 resource, block, handover; có API và fixture | Cần kịch bản dữ liệu riêng để thấy tác động lên availability |
| Voucher, hoàn tiền nền tảng, giải ngân | 0 voucher, voucher uses, outbound orders tại snapshot | Chỉ xem năng lực từ schema/Mock nghiệm thu; cần dữ liệu riêng. Không sửa chính sách |
| Bản đồ và tuyến đường | Có danh sách điểm, 0 tọa độ/mapUrl trong bản công bố của 9 điểm | Có màn hình danh sách, chưa đủ dữ liệu chỉ đường thực tế |

Mỗi demo mới cần chỉ rõ nhóm người xem, thứ tự đi qua ba vai, phiên bản dữ liệu, mốc thời gian và số lượng cần có. Trạng thái trong mục này là khả năng và mức sẵn sàng dữ liệu, không phải kết quả kiểm thử lại toàn bộ sản phẩm.