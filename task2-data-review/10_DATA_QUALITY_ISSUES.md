# Các vấn đề chất lượng dữ liệu

| Mã | Ưu tiên | Kiểm tra và kết quả | Ảnh hưởng |
|---|---|---|---|
| DQ-01 | Cao | 4 trải nghiệm NepQuality có category chung NEP_SHOW_2026. Không offer nào của nhóm này có dấu ẩm thực/gói | Flutter phân loại Dịch vụ khác, lọc Trải nghiệm có thể bỏ sót ngay cả khi API trả dịch vụ |
| DQ-02 | Cao | 19/28 bản ảnh là trùng vượt bản đầu theo SHA-256; 9 nội dung riêng | Nhiều nội dung và hộ giống nhau, khó nhận biết điểm thật |
| DQ-03 | Cao | Dùng ảnh Tả Van/Tây Bắc cho bối cảnh Trà Vinh, gồm cả sản phẩm và hoạt động ven biển | Dễ tạo kỳ vọng sai. Metadata hiện chỉ ghi nguồn thiết kế, thiếu căn cứ xác nhận thực địa |
| DQ-04 | Cao | 9/9 điểm thiếu tọa độ và link maps; 9/9 có địa chỉ chữ tổng hợp | Thấy điểm trong danh sách, thiếu điểm đến cho thao tác chỉ đường |
| DQ-05 | Vừa | 5/9 điểm, 3/15 dịch vụ thiếu album công khai; 5/5 hồ sơ không có album, 4/5 có avatar | Album và avatar cần được thống kê riêng. Không đếm thiếu ảnh phòng hay đặc sản vì 4/4 mỗi nhóm có ảnh |
| DQ-06 | Vừa | 3/15 dịch vụ đã duyệt không có lịch mở trong cửa sổ 30 ngày; 1 slot tương lai nằm sau cửa sổ | Khách có thể đọc dịch vụ và chưa thể chọn giờ gần. Probe dùng chủ đích để kiểm điều kiện |
| DQ-07 | Vừa | 1 cụm trùng tên chuẩn hóa, gồm 2 dịch vụ probe; 0 cụm ở các loại công bố còn lại | Cần mã nội dung ổn định khi tái tạo, tên không đủ để matching mọi lần |
| DQ-08 | Vừa | 0 banner, bài viết, review, resource, block, Voucher và lệnh Mock tiền ra trong snapshot | Bộ demo chưa bao quát toàn bộ năng lực đã có ở code và test |
| DQ-09 | Vừa | Tên hoặc mô tả có nhãn demo, nhưng dùng địa danh nhận diện thật và ảnh không đúng vùng | Nhãn nên có ở danh sách, chi tiết, banner và chứng từ mẫu để giảm hiểu nhầm |
| DQ-10 | Thấp | Giá phòng 390.000–540.000đ/đêm; offer dương 110.000–570.000đ; 2 giá nền bằng 0 là MENU tính theo món; đặc sản 65.000–80.000đ tham khảo | Không thấy giá âm/0 ngoài nhóm MENU trong snapshot. Giá mới chỉ đối chiếu tính hợp lệ và đơn vị, chưa đánh giá giá thị trường |
| DQ-11 | Thấp | 0 nội dung công bố thiếu mô tả ở 5 nhóm có dữ liệu; 0 hộ thiếu điểm; 0 dịch vụ thiếu offer active; 0 slot lệch thời lượng mặc định | Đo các điều kiện hữu hạn, không suy ra mọi trạng thái đã đủ mở bán trong mọi thời điểm |
| DQ-12 | Vừa | Menu có 4 món nhưng chưa có món kèm nguồn nguyên liệu hay chính sách dị ứng theo từng món | Chỉ ghi chú ăn kiêng ở booking, chưa đủ làm cam kết an toàn thực phẩm trong dữ liệu trình diễn |
| DQ-13 | Vừa | Khi gọi cùng tên địa phương khác cấp/khác cách ghi, asset và chuỗi lưu có thể khác nhau | Chưa có mã hành chính để gộp alias rõ ràng |

Số đếm công bố dùng revision hiện hành. Ảnh giá/địa danh chỉ thuộc demo. [Bảng đối chứng](evidence/inventory.json) · [Chi tiết ảnh](07_MEDIA_INVENTORY.md).