# Taxonomy và mapping

| Nhóm | MySQL | Backend | Khách | Hộ | Admin | Mức hỗ trợ | Mapping đề xuất |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Lưu trú | rooms + nơi phục vụ | public rooms/availability, item ROOM | Lưu trú theo đêm | Lưu trú | Phòng lưu trú | Đã có đặt phòng, kiểm tra lịch chặn và sức chứa | room + venue |
| Ẩm thực | services + mealMode/ addons trong offer | services?meals=true, item SERVICE | Đặt món, chọn giờ, người và ghi chú | Ẩm thực | Dịch vụ / trải nghiệm | Đã có MENU và HOST_CHOICE | nhóm dining, mealMode độc lập |
| Trải nghiệm | services + category | public/services, mọi service đặt ở slot | Lọc nhóm trải nghiệm của trang | Trải nghiệm hoặc Dịch vụ khác theo regex | Dịch vụ / trải nghiệm | Có đặt lịch, NepQuality chưa gắn đúng taxonomy | nhóm experience, gắn bằng dữ liệu có duyệt |
| Đặc sản | local_products, kind PRODUCT | public/products và hỏi hộ | Đặc sản, liên hệ | Đặc sản | Sản phẩm địa phương | Giới thiệu, không có giao dịch hàng hóa | local_product |
| Thuê xe | Chưa có loại riêng, resources chỉ vận hành | Có thể mô tả bằng service PER_HOUR/PER_UNIT, không có luồng thuê chuyên biệt | Không có shortcut thuê xe trong mốc đã chốt | Dịch vụ khác hoặc Đồ dùng | Admin có thể định danh danh mục, chưa sinh luồng riêng | Chưa triển khai riêng | rental, chờ thống nhất |
| Hướng dẫn | cultural_articles có EXPERIENCE_GUIDE; service chung | public/articles; dịch vụ đặt theo giờ nếu được gắn cấu hình | Bài đọc hoặc trải nghiệm theo service | Bài viết, dịch vụ | Bài viết địa phương, Dịch vụ | Bài đọc có thật, chưa có đặt hướng dẫn viên chuyên biệt | guide_article tách guided_service |
| Gói dịch vụ | services + offer FIXED_PACKAGE | public/services?pricingType=FIXED_PACKAGE | Gói kết hợp | Gói kết hợp | Offer Gói cố định | Suất nhóm có thật, chưa có cấu phần và quota riêng | bundle chờ quyết định; pricingType độc lập |
| Dịch vụ bổ trợ | offer.addons và addons_snapshot | Theo lựa chọn trong quote | Chọn món/phần bổ sung | Sửa offer | Xem cấu trúc offer | Có add-on theo offer, resourceFree | addon thuộc offer |
| Hộ dân | households, content_revisions | public/households | Hồ sơ và bộ sưu tập | Hồ sơ, Tổng quan | Hộ dân | Thực thể chủ thể, không là sản phẩm bán | provider |
| Điểm phục vụ | places, content_revisions | public/places, gắn theo hạng mục | Điểm, Chỉ đường | Điểm phục vụ | Điểm phục vụ | Địa điểm riêng với chủ thể | venue |

Flutter dùng mealMode → FIXED_PACKAGE → regex category.code/name → Dịch vụ khác. Backend lọc theo offer hoặc category; nhóm Trải nghiệm của khách được lọc bổ sung trên trang đã tải. Admin đọc kind SERVICE, PRODUCT, CONTENT và cấu hình giá riêng. Bốn trải nghiệm gốc cùng ba dịch vụ probe mất nhóm Trải nghiệm vì dùng NEP_SHOW_2026 và không có từ khóa phân nhóm. Một service đa offer có thể thỏa nhiều filter Backend nhưng chỉ có một nhóm hiển thị.

- Loại nội dung, mục đích dịch vụ, giá và cách phục vụ là các chiều độc lập. PER_NIGHT áp cho phòng. Offer dùng PER_PERSON, PER_GROUP, PER_TRIP, FIXED_PACKAGE, PER_HOUR, PER_UNIT. PER_UNIT có đơn vị tự đặt và số người/đơn vị.
- SHARED/EXCLUSIVE là cách phục vụ, MENU/HOST_CHOICE là cách ăn. Chọn món thêm từ offer không tạo sản phẩm hoặc một reservation độc lập.
- Gói cố định là một offer và một hạng mục. Giỏ hỗn hợp tạo nhiều hạng mục phòng/dịch vụ của hộ. Danh sách trong gói hiện là mô tả, chưa có khóa trừ tồn từng cấu phần.

Mã nguồn đối chiếu nằm tại backend/src/{catalog,services,bookings}, Flutter service_group.dart và discovery_pages.dart, React App.jsx và components.jsx. Bản đề xuất chưa đổi enum hoặc API.
