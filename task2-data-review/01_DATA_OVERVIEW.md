# Hiện trạng dữ liệu Nếp. sau Task 1

Mốc phân tích sản phẩm **027b7731e865b58c7c82e59c49cc62bcb59501a4**. Khảo sát ngày 16/12/2026 theo giờ Việt Nam. Đọc source, migration và OpenAPI từ worktree nghiệm thu. Số liệu được chụp bằng truy vấn chỉ đọc trên MySQL 8.4.11 cô lập, bổ sung GET API local và quan sát Flutter Web/React Admin.

- Kiến trúc có 72 bảng nghiệp vụ và 824 cột, từ chủ thể/hồ sơ/điểm đến giữ chỗ và Ledger. Địa phương hành chính là asset riêng của Flutter và bản ghi nghiệp vụ dùng chuỗi.
- NepQuality gốc có 4 hộ, 8 điểm, 4 phòng, 12 dịch vụ, 4 sản phẩm và 8 đơn. Demo đang chạy có 5 hộ, 9 điểm, 15 dịch vụ, 61 khung giờ và 11 đơn do các lượt kiểm thử trước.
- 28 bản ghi ảnh trả HTTP 200, gồm 24 ảnh bìa/album và 4 avatar. Chỉ có 9 nội dung khác nhau theo SHA-256. Nhiều ảnh minh họa có nguồn thiết kế Tây Bắc, khác bối cảnh demo Trà Vinh.
- Taxonomy là vướng mắc lớn nhất. Nhóm trải nghiệm suy từ tên/mã danh mục ở Flutter. Bốn trải nghiệm NepQuality dùng danh mục chung, làm chúng được nhận dạng thành Dịch vụ khác.
- Demo có 9 điểm với địa chỉ dạng văn bản. Cả 9 điểm chưa có tọa độ hay liên kết bản đồ. Màn hình Bản đồ là danh sách dẫn tới công cụ chỉ đường nếu điểm có dữ liệu.
- Banner, bài viết, đánh giá, tài nguyên, lịch chặn, Voucher và hoàn tiền Mock đều chưa có hàng minh họa tương ứng trong snapshot này. Kiểm tra phần nào tồn tại qua mã, Swagger và ca fixture độc lập.
- Gói ghi nhận theo một offer giá cố định. Giỏ nhiều hạng mục là luồng khác, có lịch và cam kết theo từng dòng của một hộ.

**Cách đọc gói**  
[Quan hệ và schema](02_DATABASE_AND_RELATIONSHIPS.md) · [Từ điển trường](03_DATA_FIELD_DICTIONARY.md) · [Số lượng](04_CURRENT_DATA_INVENTORY.md) · [Taxonomy](05_SERVICE_TAXONOMY.md) · [Các vấn đề](10_DATA_QUALITY_ISSUES.md) · [Quyết định cần duyệt](14_OPEN_DATA_DECISIONS.md) · [Chỉ mục ảnh](15_SCREENSHOT_INDEX.md).

Phạm vi thống kê là dữ liệu tổng hợp thử nghiệm. Báo cáo chứa số đếm, bí danh giả, metadata ảnh và giá demo. Dịch vụ demo đã chạy từ trước phục vụ quan sát dữ liệu làm giàu. Ảnh Task 1 tái dùng được ghi nguồn từng tệp. Có 13 ảnh chụp mới và 21 ảnh dùng lại. Không có kết luận về dữ liệu chính, quyền hình ảnh thực địa hoặc giá thị trường.