# F1 · Hình ảnh và dữ liệu

**Kiểm lại F3.1 ngày 17/12/2026.** BN04 vẫn có ID 2 và ảnh HTTPS trả HTTP 200. Điều kiện công khai hiện chưa tới, theo lịch bắt đầu **07:00 ngày 19/12/2026** giờ Việt Nam. Kiểm khách thấy và bấm CTA đúng đích dịch vụ cần chạy lại trong cửa sổ thật. Các trang H05 được kiểm trên nội dung Task 2. Giao dịch chỉ đọc xác nhận lại đúng schema Task 2 có 114 khung giờ và 37 đơn. [Đối chứng](evidence/f31/demo-ui.json)

Mốc 027b7731e865b58c7c82e59c49cc62bcb59501a4. Ngày D 16/12/2026. Kiểm lại ngày 17/12/2026 trên cùng schema MySQL test. [Đối chứng](evidence/f1-results.json)

| Ảnh thêm | Phạm vi và thông số | Ghi công |
|---|---|---|
| BN04-IMG01 | Banner trải nghiệm, vườn thanh long Đức Mỹ minh họa cảnh quan vùng. JPEG HTTPS 960 × 540, 211.863 byte. | TUIBAJAVE, CC BY-SA 4.0. [Ảnh gốc](https://commons.wikimedia.org/wiki/File:A_pitaya_farm,_%C4%90%E1%BB%A9c_M%E1%BB%B9,_C%C3%A0ng_Long,_Tr%C3%A0_Vinh.jpg) |
| AR13-IMG01 | Bảo tàng Khmer năm 2013, hồ sơ biên tập của bài chờ duyệt. WebP 1120 × 840. | Bùi Thụy Đào Nguyên, CC BY-SA 3.0. [Ảnh gốc](https://commons.wikimedia.org/wiki/File:B%E1%BA%A3o_t%C3%A0ng_Khmer_%E1%BB%9F_Tr%C3%A0_Vinh.jpg) |
| AR15-IMG01 | Toàn cảnh Chợ Trà Vinh năm 2013, hồ sơ biên tập. WebP 1120 × 840. | Bùi Thụy Đào Nguyên, CC BY-SA 3.0. [Ảnh gốc](https://commons.wikimedia.org/wiki/File:Ch%E1%BB%A3_Tr%C3%A0_Vinh.jpg) |

285 vị trí gồm **2 ảnh banner, 4 ảnh biên tập, 279 BLOCKED**. Hai WebP mới được lưu một bản mỗi ảnh. AR10 và AR12 tham chiếu bản hiện có. Sáu ảnh đạt kiểm định dạng, kích thước, SHA-256, dHash và dung lượng 100–300 KB. API trả album rỗng đúng ở sáu đối tượng ưu tiên được thử. Album, bìa và thứ tự ảnh thực của H01/H05 còn chờ ảnh đúng chủ thể. Quyền ảnh riêng/công khai được kiểm bằng fixture Playwright Admin. H01/H05 cần avatar được đồng ý, bìa, ảnh đón khách, ảnh riêng H05-R01/R02, H05-S01/S03 và H05-PR01. [Bảng đủ 285 hàng](evidence/media-register.csv) · [Ca ảnh lỗi trên Chrome](evidence/browser-boundaries.json)

| Banner | Kết quả | Đích |
|---|---|---|
| BN01 | ID 1, đang hiển thị, thứ tự 10 | Điểm phục vụ |
| BN02 | BLOCKED, chờ ảnh phòng nhà vườn đủ quyền và HTTPS | Lưu trú |
| BN03 | BLOCKED, chờ ảnh mâm cơm đúng bối cảnh đủ quyền và HTTPS | Đặt món |
| BN04 | ID 2, thứ tự 40, API ảnh 200. Bật theo lịch 19/12 lúc 07:00 tới 30/12 lúc 21:00. Chờ ngày mở để thử CTA công khai bằng Flutter. | Dịch vụ |
| BN05 | BLOCKED, chờ ảnh đặc sản/đồ thủ công đúng khu vực đủ quyền và HTTPS | Đặc sản |

- Rà 12 hộ, 17 điểm, 16 phòng, 60 dịch vụ, 63 offer, 27 món, 20 đặc sản và 16 bài theo ánh xạ Task 2. Đọc tên, mô tả, owner, địa phương, điểm, thời lượng, sức chứa, điều kiện phòng và toàn bộ giá offer/món của các bản công khai; đọc offer chưa duyệt qua quyền hộ. Có 14 bài công khai, AR13 chờ duyệt, AR16 nháp. [Đối chiếu F1](evidence/f1-results.json) · [Nguồn văn hóa và địa danh](../task2-data-implementation/CONTENT_AND_MEDIA_SOURCES.md)
- H05-S05 đổi từ “Đạp xe trong sân mô phỏng (mô phỏng)” thành “Đạp xe trong sân (mô phỏng)” qua revision, gửi và Admin duyệt. Revision công khai 153, offer giữ nguyên. Lượt chạy lại nhận cùng ID.
- H09 EXPIRING, H10 EXPIRED, H11 PENDING và H12 NOT_ACTIVATED. H11-P01 còn là đề xuất. Giữ baseline 114 khung, đọc lại thấy 37 đơn. H05-R01 xung đột đêm 19/12 và quote 415.000 đồng cho đêm 20/12. H05-S01 có hai khung mở 19/12 và 25/12 lúc 08:00. Lịch hiện đủ cho demo đã kiểm, chưa cần nạp thêm.

Để đọc lại dữ liệu trên schema thử đang chạy, dùng node final-product-acceptance/f1-data.mjs từ thư mục gốc sau khi bật API cổng 5098. Script kiểm marker, commit và Mock, đọc các danh sách đã duyệt, bản nháp/đang chờ trong phạm vi sở hữu và nguồn ảnh. Chế độ mặc định không gửi yêu cầu sửa nội dung hoặc banner. Khi lịch trình diễn đổi, kiểm lại ngày và tồn chỗ trước khi sử dụng kết quả quote mẫu. [Cách bật API và ba giao diện](../task2-data-implementation/SEED_AND_RESTORE_GUIDE.md)
