# Quyết định chờ chủ dự án

| Mã | Cần chốt | Phương án đề xuất để thảo luận | Phụ thuộc |
|---|---|---|---|
| T2-01 | Taxonomy dùng chung | Định nghĩa mã nhóm ổn định cho Trải nghiệm, Ẩm thực, gói và dịch vụ khác. Giữ trường loại giá và chế độ phục vụ riêng | Chọn danh mục một hay nhiều nhãn, cách áp với dữ liệu cũ |
| T2-02 | Thuê xe và Hướng dẫn | Giữ ngoài menu chính đến khi chốt nhu cầu. Phân biệt bài hướng dẫn và dịch vụ người dẫn, phân biệt đồ dùng tài nguyên và sản phẩm thuê | Có cần chỗ nhận/trả, lịch người hướng dẫn hoặc kiểm kê thiết bị riêng |
| T2-03 | Gói | Chọn tiếp tục offer một suất hoặc bổ sung cấu phần có cam kết riêng sau khi định nghĩa nghiệp vụ | Giá, sức chứa, hủy, đổi lịch của từng phần; giữ riêng giỏ hỗn hợp hiện hành |
| T2-04 | Dữ liệu địa phương | Giữ tên hiển thị và mã đối chiếu rõ nguồn. Hiển thị nơi đón từ điểm phục vụ, lưu snapshot đơn theo phiên bản | Địa chỉ sau cập nhật hành chính và bộ alias được chủ dự án xác nhận |
| T2-05 | Chuẩn nội dung | Chốt bộ tối thiểu cho hộ/điểm/phòng/ẩm thực/trải nghiệm/đặc sản. Gắn nhãn demo ở thẻ, chi tiết và mẫu dữ liệu công bố | Có cần mô tả ngắn, phạm vi phục vụ, ngôn ngữ, điều kiện trẻ em |
| T2-06 | Ảnh | Phân vai avatar/bìa/album, đặt ngưỡng trùng theo bộ sưu tập, lưu nguồn/giấy phép và nhãn minh họa | Danh sách nguồn được phép, thông tin ảnh thực địa có đồng ý |
| T2-07 | Quy mô demo | Chốt số hộ và mỗi trạng thái cần quan sát, tách seed chuẩn và probe thử biên | Số ngày vận hành, nhóm người xem, bộ kiểm chứng API |
| T2-08 | Tái tạo | Ngày gốc theo +07, key ổn định, replay có checkpoint, thư mục backup đồng bộ ảnh và dữ liệu | Vòng đời máy thử, chính sách làm mới, quyền chạy seed |
| T2-09 | Số tài chính trình diễn | Chọn đơn Mock/Offline, hai nguồn số liệu, trạng thái hoàn và Voucher đã được hỗ trợ | Chính sách đã nghiệm thu và nguồn phân tách, không phát triển tài chính |
| T2-10 | Kiểm soát dữ liệu trước công bố | Chọn trường bắt buộc/phê duyệt ảnh và đối chiếu quyền dùng nội dung/cách liên hệ | Người chịu trách nhiệm xác minh dữ liệu công khai và nhãn demo |

Các quyết định trong bảng là đầu vào cho vòng chuẩn bị dataset tiếp theo. Đợt này dừng ở khảo sát và bàn giao, không áp chính sách hay sửa dữ liệu sản phẩm.