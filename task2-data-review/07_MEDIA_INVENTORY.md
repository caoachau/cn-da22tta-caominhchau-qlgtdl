# Hình ảnh và media

| Nguồn | Quan sát | Phạm vi |
|---|---|---|
| Repository | 91 tệp ảnh frontend/backend được Git theo dõi, 51 SHA-256 khác nhau, 40 bản lặp vượt bản đầu | Gồm ảnh trình diễn và asset kỹ thuật, icon ứng dụng được nhân theo module. Không xem mọi bản trùng là lỗi |
| Asset thiết kế Flutter | 19 tệp JPEG ở tourism_ui/assets/images; provenance thiết kế nằm trong design-source.json | Ảnh mặc định minh họa; phần metadata không đủ chứng minh quyền sử dụng ảnh ngoài thiết kế |
| Ảnh upload tại demo | 28/28 HTTP 200, 9 nội dung khác nhau, 7 nhóm trùng; 19/28 (67,9%) lặp theo SHA-256 | WebP 512×279 cho cả 28, 1.192.118 byte tổng; 21.414–50.194 byte/tệp |
| Media theo chủ lớp | 4 avatar hộ, 4 điểm, 4 phòng, 12 dịch vụ, 4 sản phẩm | 28 object key; nội dung bytes có thể giống nhau dù key khác |
| URL bên ngoài | Banner có imageUrl HTTPS; snapshot có 0 banner | Không gọi Internet để thu thập hay thăm URL ngoài. Script Commons cũ được kiểm kê ở tài liệu seed |
| Placeholder | Chưa có ảnh thực tế; mẫu đang tải; thử lại nếu request lỗi | Ảnh Task 1 giữ đủ trạng thái, xem chỉ mục |

Trong 28 ảnh HTTP, chưa thấy object bị mất và kích thước phản hồi khớp metadata. Phép dHash chỉ gợi ý tệp tương tự, không nhận dạng địa điểm hay bản quyền. Đối chiếu mô tả nguồn cho thấy các mẫu Tả Van, thung lũng miền núi, trải nghiệm cùng người Mông và thổ cẩm được dùng lại cho nội dung Trà Vinh. Ảnh minh họa nhà miền núi xuất hiện cả trên một sản phẩm và trải nghiệm ven biển. Cần đối chiếu địa điểm, đối tượng và giấy phép trước khi chọn bộ trình diễn chuẩn.

Ảnh là tài sản của revision. Ảnh đại diện hộ dùng vị trí 12; album dùng 0–11. API upload đơn tối đa 8 MiB, lô tối đa 24 MiB; tối đa 12 ảnh album. Sắp xếp cùng bìa có token chống sửa đồng thời. Bản nháp có thể sao chép tham chiếu để giữ bản công bố cũ. Khách thấy ảnh bản công bố, Admin được preview bản duyệt theo quyền. Hệ thống có driver local và S3 theo cấu hình, demo dùng local. Dữ liệu avatar và object key không dùng thay metadata nguồn ảnh.

[CSV tệp repository](evidence/repository-media.csv) · [CSV upload và HTTP](evidence/demo-media.csv) · [JSON phát hiện trùng](evidence/media-inventory.json). Chỉ số byte là phép đo trên dữ liệu thử tại thời điểm khảo sát.