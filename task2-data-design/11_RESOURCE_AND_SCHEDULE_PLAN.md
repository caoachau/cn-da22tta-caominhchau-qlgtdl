# Lịch tương đối, sức chứa và tài nguyên

D là ngày diễn theo Asia/Ho_Chi_Minh. Resolve D+N và giờ địa phương thành ISO +07:00 có giây nguyên. Bốn mẫu trên mỗi service dùng slot lịch sử, ngày diễn, gần và xa. H10 setup lịch trước kỳ hết hạn. H12 giữ lịch PRIVATE/DRAFT sau khi nội dung đạt điều kiện, bản chưa duyệt chỉ để kế hoạch. 240 là tổng thiết kế, không đồng nghĩa 240 slot public trong cùng schema.

| Mã | Hộ | Điểm bối cảnh | Tài nguyên | Loại | Số |
| --- | --- | --- | --- | --- | --- |
| H01-Q01 | H01 | H01-P02 | Bộ thực hành dùng chung (mô phỏng) | POOL | 8 |
| H01-Q02 | H01 | H01-P02 | Bàn thao tác của điểm (mô phỏng) | SINGLE | 1 |
| H02-Q01 | H02 | H02-P01 | Bộ thực hành dùng chung (mô phỏng) | POOL | 8 |
| H03-Q01 | H03 | H03-P02 | Bộ thực hành dùng chung (mô phỏng) | POOL | 8 |
| H03-Q02 | H03 | H03-P02 | Bàn thao tác của điểm (mô phỏng) | SINGLE | 1 |
| H04-Q01 | H04 | H04-P01 | Bộ thực hành dùng chung (mô phỏng) | POOL | 8 |
| H04-Q02 | H04 | H04-P01 | Bàn thao tác của điểm (mô phỏng) | SINGLE | 1 |
| H05-Q01 | H05 | H05-P02 | Xe đạp trong hoạt động có người dẫn (mô phỏng) | POOL | 8 |
| H05-Q02 | H05 | H05-P02 | Bộ bàn và vật dụng khu bếp (mô phỏng) | SINGLE | 1 |
| H06-Q01 | H06 | H06-P02 | Bộ thực hành dùng chung (mô phỏng) | POOL | 8 |
| H07-Q01 | H07 | H07-P01 | Bộ thực hành dùng chung (mô phỏng) | POOL | 8 |
| H07-Q02 | H07 | H07-P01 | Bàn thao tác của điểm (mô phỏng) | SINGLE | 1 |
| H08-Q01 | H08 | H08-P02 | Bộ thực hành dùng chung (mô phỏng) | POOL | 8 |
| H09-Q01 | H09 | H09-P01 | Bộ thực hành dùng chung (mô phỏng) | POOL | 8 |
| H10-Q01 | H10 | H10-P01 | Bộ thực hành dùng chung (mô phỏng) | POOL | 8 |
| H12-Q01 | H12 | H12-P02 | Bộ thực hành dùng chung (mô phỏng) | POOL | 8 |

**Điểm kiểm dữ liệu**
 
| Tình huống | Thiết lập mong đợi |
|---|---|
| Phòng còn trống/đã giữ | H01-R01 có lượt D+4. Đối chiếu D+2 là cửa sổ khác, dùng API trước/sau hold |
| Gần đầy | B004 giữ 2 + B013 xác nhận 5 trên slot T03 trải nghiệm đầu của H07. API còn 1 khi chạy tại checkpoint và hold còn hạn |
| Hết chỗ | B002 giữ 2 + B012 xác nhận 6 trên T03 của trải nghiệm đầu H05; cùng offer SHARED và sức chứa 8 |
| Tạm ngưng | BL01/BL03 chặn phòng. BL02 rút toàn bộ đồ dùng H05-Q01 theo giờ D+4 khi không có phân bổ. Thử riêng BL02-PROBE D+3 lúc 09:00–09:10 giao khoảng dọn của T03 và kỳ vọng AVAILABILITY_CONFLICT |
| Tài nguyên dùng chung | Pool H05-Q01 cho xe đạp trong hoạt động, gắn slot của cùng service ở hai ngày. Một suất có 8 chỗ người nhưng chỉ phân bổ 4 xe, 1 xe/người. Trước khi có đơn, thử yêu cầu 4 người đủ và 5 người bị chặn. Bảng thực hành dùng SESSION_SHARED; thêm 15 phút trước và sau để kiểm giao cắt |
| Khoản bổ sung lúc phục vụ | Slot phụ H05/H03 nằm trong cửa sổ đơn cơ sở. Khi viết fixture gửi trước giờ bắt đầu mới và trước khi đơn cơ sở kết thúc. Công suất kiểm ở quote lần cuối |
| Hộ gần/hết hạn hoặc chưa mở bán | H09 còn hạn theo hợp tác tại điểm D; H10 xem lịch sử, API chặn giữ mới trong phạm vi chính sách; H12 không quảng cáo giờ còn chỗ |

Giá, người và công suất chỉ có hiệu lực khi API trả đủ trường tại thời điểm trình diễn. Khoảng không trống của phòng tính theo hợp đồng giờ nhận/trả, lát cắt theo giờ của slot theo giá và thời lượng đã lưu. Kiểm theo tập reservation hiện hành; cộng cả khoảng prep/cleanup khi đánh giá đồ dùng. Tạo slot qua API hộ, dùng placeId đã xác minh thuộc cùng hộ, offer approved và hợp tác theo hiện trạng. Sức chứa còn lại là giá trị tính từ các cam kết, không có trường seed đặt trực tiếp.

[240 slot](data/slots.csv) · [Phân bổ và quota](data/slot-assignments.csv) · [Lịch chặn](data/blocks.csv).
