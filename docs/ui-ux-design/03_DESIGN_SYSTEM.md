# Design System Nếp.

## Token và sử dụng

| Token | Giá trị | Dùng cho |
|---|---|---|
| Thương hiệu | `#164D3D` | Nút chính chữ trắng, logo, focus, trạng thái tích cực với chữ |
| Hành động | `#27866D` | Icon/đường chỉ báo và trạng thái chọn có nhãn. Chữ trắng cỡ thường trên màu này đạt 4,45:1, dùng nền thương hiệu cho CTA thường |
| Nền nhấn | `#E6F0E9` | Thẻ chọn, thanh ngữ cảnh, thông báo thông tin |
| Nền ứng dụng · thẻ | `#FAF9F6` · `#FFFFFF` | Nền và vùng nhập, tránh mọi thẻ đều có bóng |
| Chữ chính · phụ | `#202B26` · `#64716A` | Chữ chính và mô tả, số tiền/hạn dùng chữ chính |
| Đường viền | `#E1E6E0` | Phân khu. Đường viền điều khiển cần nhìn rõ dùng `#87958C` |
| Điểm nhấn | `#C8A46B` | Chi tiết thương hiệu và nền trang trí. Nhãn đọc luôn dùng chữ sẫm |
| Cảnh báo | `#614718` trên `#FBF0DA` | Có icon, lời giải thích và mốc nếu có |
| Lỗi, nguy hiểm | `#982D35` trên `#F9E8E8` | Lỗi trường, hành động hủy quan trọng. Nút nguy hiểm dùng nền đỏ sẫm chữ trắng |

Khoảng 4/8/12/16/24/32 dp. Lề màn 16–20 dp. Bán kính input/nút 12 dp, thẻ/bộ lọc 16 dp, sheet 20–24 dp. Giữ Plus Jakarta Sans có dấu Việt. Tiêu đề 28/36, mục 20/28, nội dung 16/24, nhãn 14/20, ghi chú 12–13/18. Giá trị tiền dùng số cùng bề rộng. Vùng chạm 48×48 dp, icon thường 20–24 dp, label tab đủ rõ ở màn 360 dp. Khi phóng chữ, cho phép nhiều dòng và ưu tiên cuộn khu nội dung. Web prototype dùng icon Phosphor đã có trong dự án, chuyển sang icon phù hợp của Flutter khi triển khai. Animation chỉ có phản hồi nhẹ, tôn trọng giảm chuyển động.

Chữ phụ trên nền ứng dụng đạt 4,85:1 và chữ trắng trên nền thương hiệu đạt 9,71:1 theo cặp màu tĩnh. Kiểm tra lại khi dùng ảnh nền, trạng thái vô hiệu và kích thước chữ nhỏ.

## Thành phần và quy ước

| Thành phần | Nội dung và hành vi | Trạng thái bắt buộc |
|---|---|---|
| Header + thanh điều hướng | Tab gốc có tiêu đề/nhận diện, trang con có Quay lại có ngữ cảnh. 5 tab gắn nhãn. Số mới đọc được qua tên, tránh chỉ dùng màu | Đã chọn, nhắc, focus, loading nhẹ |
| Tìm, lọc, tab | Từ khóa và địa phương ổn định khi đổi chế độ. Bộ lọc tạm trong sheet, chỉ áp dụng khi bấm Áp dụng | Đã chọn, trống, đặt lại, số kết quả đã xác định |
| Nút | Chính cho bước tiếp. Phụ để xem/đổi. Nguy hiểm nêu ảnh hưởng và xác nhận. Vô hiệu có lý do ngay gần nút | Focus, busy, unavailable và điều kiện cần làm |
| Thẻ hộ/điểm | Tên, khu vực, mối quan hệ hộ–điểm, ảnh hiển thị nếu có | Ảnh dự phòng, trạng thái công khai |
| Thẻ phòng/dịch vụ/sản phẩm | Loại thật, tên, điểm, đơn vị giá. Lưu là nút riêng. Sản phẩm dùng CTA liên hệ | Giá tham khảo, không có lịch, đã lưu |
| Thẻ đơn | Mã, tên đối tác, lịch, người, bước tiếp theo. Tiền hiển thị theo nguồn và quyền | Hạn, chờ, xử lý, đóng, quá hạn |
| Thẻ công việc | Việc + người cần làm + hạn + nút đúng đối tượng | Khẩn, đã xử lý, chờ người khác |
| Thẻ lịch | Ngày, loại sự kiện, điểm, số khách hoặc sức chứa | Đã có cam kết, đang mở, đóng, xung đột, hết chỗ |
| Thẻ tài chính | Nguồn, trong kỳ hay tại thời điểm, giá trị, mốc và căn cứ | Trống, chưa đối soát, đã ghi nhận, ngoài quyền |
| Form, ngày giờ và số lượng | Label luôn hiện, tự điền có thể sửa, mô tả đơn vị, giới hạn ngay trường, giữ dữ liệu khi quay lại | Lỗi ngay trường, lỗi toàn cục, retry, xung đột dữ liệu |
| Bottom sheet và dialog | Tác vụ ngắn, dùng heading, focus vào tiêu đề, trả focus về nút gọi. Màn đầy đủ cho form dài | Mở, đóng, phần cuộn, xác nhận rủi ro |
| Thông báo và tiến trình | Mô tả người cần hành động. Thông báo sau gửi đưa tới cùng đối tượng. Giữ nút đi tiếp khi toast biến mất | Cập nhật thành công, từ chối, chờ, hết hạn |
| Tải, trống, lỗi | Skeleton có nhãn đọc, trống giải thích bước tiếp, thử lại giữ context. Thành công xác nhận đối tượng cụ thể | Lỗi quyền, mất mạng, báo giá cũ, khôi phục thao tác gửi |

Tên ngữ nghĩa đi theo hành động, chẳng hạn “Mở đơn DC-000001”, “Tăng số khách” và “Bỏ lưu Phòng tre hướng vườn”. Ngày giờ, giá và nơi đón là nội dung đọc riêng của thẻ. Trạng thái đi cùng chữ, icon và độ tương phản. Nhóm tab thông báo mục đang chọn đúng một lần. Test bàn phím và screen reader trên native nằm trong nghiệm thu triển khai.

[Wireframe và màn tình huống](16_VISUAL_INDEX.md)
