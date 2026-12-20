# Kế hoạch hình ảnh và quyền sử dụng

**Shot list** 285 mục gắn với từng hộ/điểm/phòng/dịch vụ/sản phẩm/bài/banner, phân vai avatar, bìa, album, minh họa bài và banner. [CSV shot list](data/media-shot-list.csv) · [JSON shot list](data/media-shot-list.json).

- Bỏ khỏi bộ đề xuất các ảnh Tây Bắc, Tả Van và ảnh không khớp chủ thể được phát hiện trong Task 2 Data Review. Giữ phạm vi khảo sát ở metadata, không thu thập hàng loạt.
- Ưu tiên ảnh do dự án tự chụp/đặt chụp hoặc được cấp quyền trực tiếp. Commons là nguồn ứng viên theo từng file, không mặc định toàn bộ ảnh có cùng giấy phép. Cổng địa phương dẫn nguồn dữ kiện, không mặc định ảnh được quyền sao chép.
- Mỗi asset cần tác giả/tổ chức, URL file hoặc mã biên bản bàn giao, giấy phép, ngày đối chiếu, chứng cứ đồng ý, nội dung thật và đối tượng được phép. Lưu cả bản gốc, SHA-256 và biến thể sau nén. Các cột đang trống là chưa xác minh. Không công bố trước khi kiểm quyền và nội dung khớp khu vực. Ảnh tạo AI nếu chủ dự án duyệt chỉ làm minh họa, có nhãn và provenance riêng; bộ này không tạo ảnh AI.
- Khung định hướng avatar 1:1, bìa 3:2, album/bài 4:3, banner 16:9. Ảnh có khoảng trống cho khung crop và chữ banner. Kiểm ảnh thực tế trên mobile, tablet, Admin và đối chiếu ảnh bìa của phiên bản duyệt.
- Backend nhận JPEG/PNG/WebP một trang, không quá 25 triệu pixel, giới hạn 8 MiB/ảnh và 24 MiB/lô. Ảnh chuyển WebP, cạnh tối đa 2.000 px và loại EXIF khi tái mã hóa. Album tối đa 12 ảnh, avatar hộ ở vị trí riêng. Avatar, ảnh bìa và thứ tự phải kiểm API public/admin theo revision.
- Bản sao chính xác bằng SHA-256, tương tự bằng perceptual hash rồi rà thủ công. Không dùng cùng ảnh mô tả hai thực thể không liên quan. Banner đủ điều kiện phải tải từ HTTPS đã duyệt; ảnh bài giữ trong bộ biên tập khi endpoint chưa hỗ trợ.

[Quy tắc tái sử dụng ảnh Wikimedia Commons](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia).
