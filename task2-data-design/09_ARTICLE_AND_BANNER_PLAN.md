# Bài viết và banner dự kiến

| Mã | Hộ | contentKind | Tên | Công bố | Nguồn và việc cần xác minh |
| --- | --- | --- | --- | --- | --- |
| AR01 | H01 | PLACE_STORY | Một buổi đi bộ ở vùng nước lợ (mô phỏng) | APPROVED | S04 · Kiểm tra mốc công cộng, không ghi đường tắt vào nhà riêng |
| AR02 | H01 | EXPERIENCE_GUIDE | Chuẩn bị cho một chuyến thăm cù lao (mô phỏng) | APPROVED | S04 · Giờ phà, sức chứa thật và nội quy điểm cần xác minh |
| AR03 | H02 | PRODUCT_ORIGIN | Chuyện chiếc lá gói bánh Trà Cuôn (mô phỏng) | APPROVED | S08 · Không công bố công thức hoặc cơ sở cụ thể khi chưa có đồng ý |
| AR04 | H02 | EXPERIENCE_GUIDE | Xem một buổi gói bánh gia đình (mô phỏng) | APPROVED | S08 · Hỏi người làm nghề về công đoạn, dị ứng và khung giờ |
| AR05 | H03 | PLACE_STORY | Cồn Hô và khoảng vườn ven sông (mô phỏng) | APPROVED | S06 · Đối chiếu cây theo mùa, cách tiếp cận và địa danh |
| AR06 | H03 | EXPERIENCE_GUIDE | Đọc bảng tên cây trong vườn (mô phỏng) | APPROVED | S06 · Người giữ vườn rà loài cây; không hướng dẫn ăn cây lạ |
| AR07 | H04 | CULTURE | Nhìn tấm chiếu từ một sợi đan (mô phỏng) | APPROVED | S10 · Xin người thực hành rà nội dung và ảnh tư thế lao động |
| AR08 | H04 | PRODUCT_ORIGIN | Tấm lót sợi đi từ vật liệu nào (mô phỏng) | APPROVED | S10 · Nguồn nguyên liệu và quy cách thực phải xác minh |
| AR09 | H05 | PLACE_STORY | Hai điểm của một chuyến đi nhà vườn (mô phỏng) | APPROVED | S04 · Ký hiệu sơ đồ minh họa, không vẽ tọa độ thật |
| AR10 | H06 | PLACE_STORY | Bờ biển và những tên gọi quanh Ba Động (mô phỏng) | APPROVED | S07 · Xem quy định lối vào và ngày chụp, không đưa hướng dẫn tắm biển |
| AR11 | H06 | EXPERIENCE_GUIDE | Ghi chép cảnh quan trên bờ (mô phỏng) | APPROVED | S03 · Xác nhận an toàn theo điều kiện thực địa |
| AR12 | H07 | CULTURE | Tham quan không gian văn hóa quanh Ao Bà Om (mô phỏng) | APPROVED | S03 · Đối chiếu giờ mở cửa, nội quy ảnh và nguồn tên gọi |
| AR13 | H07 | CULTURE | Đọc chú thích ở bảo tàng văn hóa Khmer (mô phỏng) | PENDING | S03 · Đối chiếu tên hiện vật, tránh tự mô tả nghi lễ |
| AR14 | H08 | PLACE_STORY | Cồn Ông và câu chuyện vườn ven biển (mô phỏng) | APPROVED | S11 · Kiểm tra cây trồng theo mùa và mốc công cộng |
| AR15 | H09 | CULTURE | Góc đọc chuyện chợ Trà Vinh (mô phỏng) | APPROVED | S12 · Lấy nguồn cộng đồng, không gán nhãn nghề cho người thật |
| AR16 | H12 | PRODUCT_ORIGIN | Lá, lạt và mẫu bánh dùng để học (mô phỏng) | DRAFT | S08 · Đợi biên tập duyệt trước công bố |

## Banner

| Mã | Tên | API target | Thứ tự | Cửa sổ tương đối | Media |
| --- | --- | --- | --- | --- | --- |
| BN01 | Đi giữa vùng nước lợ (mô phỏng) | places | 10 | D+0 07:00 +07:00 → D+11 21:00 +07:00 | PLANNED_NEEDS_LICENSE |
| BN02 | Một đêm ở nhà vườn (mô phỏng) | rooms | 20 | D+1 07:00 +07:00 → D+12 21:00 +07:00 | PLANNED_NEEDS_LICENSE |
| BN03 | Bữa cơm dưới mái hiên (mô phỏng) | meals | 30 | D+2 07:00 +07:00 → D+13 21:00 +07:00 | PLANNED_NEEDS_LICENSE |
| BN04 | Một buổi cùng người dẫn (mô phỏng) | services | 40 | D+3 07:00 +07:00 → D+14 21:00 +07:00 | PLANNED_NEEDS_LICENSE |
| BN05 | Góc đặc sản và đồ thủ công (mô phỏng) | products | 50 | D+4 07:00 +07:00 → D+15 21:00 +07:00 | PLANNED_NEEDS_LICENSE |

Article create chỉ nhận kind/title/body. category biên tập trong manifest giúp rà nội dung, không gửi trường categoryId. Shot bài viết dùng tài liệu biên tập và kênh được phép, không gọi endpoint upload ảnh bài viết ở phiên bản này. Banner chờ asset có giấy phép và URL HTTPS được duyệt. Target router chỉ cho all, rooms, services, meals, products, households, places. Flutter có nhánh packages nhưng dùng target services theo contract hiện tại.

Phần nguồn kiểm chứng giới hạn ở địa danh/chủ đề. Giá, giờ, cơ sở, mốc giao dịch, tuyên bố dịch vụ trong bộ đều là mô phỏng; nội dung bảo tàng, nét nghề hoặc phong tục cần biên tập duyệt riêng khi chuyển từ đề cương sang bài công bố.

[CSV bài viết](data/articles.csv) · [CSV banner](data/banners.csv) · [Nguồn](data/sources.csv).
