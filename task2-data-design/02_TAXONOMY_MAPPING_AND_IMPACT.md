# Taxonomy và tác động

| Loại nội dung | Nhóm kinh doanh | Model | Danh mục chi tiết | Cách tính giá | Cách phục vụ | Giao diện V2 | Ghi chú |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ROOM | Lưu trú | rooms + placeId | — | PER_NIGHT | Công suất phòng riêng | Lưu trú | Ổn định |
| SERVICE | Ẩm thực | SERVICE category + offer | N2_DINING_HOME / N2_DINING_MENU | PER_PERSON / PER_GROUP tùy offer | SHARED/EXCLUSIVE; mealMode tách riêng | Ẩm thực / Đặt món | Dữ liệu khai theo offer, lọc Backend meals=true |
| SERVICE | Trải nghiệm | SERVICE category + offer | N2_EXPERIENCE_GARDEN / CRAFT / CULTURE | PER_PERSON / PER_GROUP | SHARED hoặc EXCLUSIVE | Trải nghiệm | Mã hiện khớp regex experience |
| SERVICE | Gói một suất | SERVICE + offer FIXED_PACKAGE | N2_PACKAGE_SESSION | FIXED_PACKAGE | Thường EXCLUSIVE | Gói kết hợp | Một booking_item / offer, không giữ quota theo phần mô tả |
| SERVICE | Bổ trợ tại điểm | SERVICE + slot/offer | N2_SUPPORT_SESSION | PER_GROUP | EXCLUSIVE | Dịch vụ khác | Đặt như hoạt động riêng tại điểm hoặc phụ phí hợp lệ |
| ADDON | Món/phần chọn thêm | service_offers.addons JSON | Danh mục theo service | Giá/món ở addon | Đi theo offer menu | Trong chi tiết offer | Không tạo service/slot hoặc tồn kho riêng |
| PRODUCT | Đặc sản giới thiệu | local_products | N2_LOCAL_FOOD / N2_LOCAL_CRAFT | Giá và đơn vị tham khảo | Trao đổi với hộ | Đặc sản | Không vào cart đặt chỗ |
| ARTICLE | Bài viết | cultural_articles.content_kind | Nhãn biên tập sao cho hợp với kind | — | — | Bài viết địa phương | Route tạo không nhận categoryId hoặc ảnh |
| RESOURCE | Tài nguyên phục vụ | resources/assignments | — | — | SINGLE/POOL; không là offer | Đồ dùng phục vụ | Xe chỉ được bố trí trong hoạt động |
| HOUSEHOLD/PLACE | Hộ và điểm | households/places + revision | — | — | — | Hộ dân, Điểm phục vụ | Chủ thể và vị trí, phân biệt dịch vụ |

| Hạng việc | Phương án |
| --- | --- |
| Thay danh mục 4 trải nghiệm NepQuality | Trong schema cô lập xác định bằng manifest: một service trải nghiệm/hộ, không dùng chuỗi tên làm điều kiện cập nhật. Chọn N2_EXPERIENCE_GARDEN hoặc N2_EXPERIENCE_CRAFT theo chủ đề đã xác định. |
| Thay danh mục 3 probe | Giữ probe tách; xác minh service ID trong bảng checkpoint tạo probe, điều kiện chưa có lịch/vượt 30 ngày. Sao lại mục đích học liệu; nếu giữ root hiện tại, dùng bản sửa + duyệt trong schema thử. |
| Bảo toàn hiển thị và đặt chỗ | Thêm category active mới bằng Admin. Tạo revision service dùng categoryId mới, copy nội dung và tham chiếu ảnh, gửi với revisionId/version/offersToken. Admin duyệt thay con trỏ công khai. Kiểm danh mục cũ vẫn active khi còn dữ liệu chưa chuyển. |
| Đa offer cùng nhóm | Hai offer ẩm thực khác mealMode vẫn cùng nhóm. Trải nghiệm bán theo người và nhóm vẫn cùng chủ đề. Hai giá gói khác nhau cùng FIXED_PACKAGE. Kiểm duyệt offer cấu trúc và danh sách theo slot. |
| Đa offer khác nhóm | Luật Flutter ưu tiên mealMode rồi FIXED_PACKAGE rồi category. API lọc theo offer, một service có thể hiện trong hai kết quả. Chuẩn dữ liệu demo dùng mỗi service một nhóm; cấu hình chéo chỉ mô phỏng trong bộ fixture tách biệt nhằm kiểm tra hành vi. |
| Nâng cấp tối thiểu nếu được duyệt | Sau vòng dữ liệu, có thể ưu tiên whitelist category.code để nhãn ổn định trên cả hai Flutter, giữ fallback regex tương thích. Backend giữ filter offer và quản trị dùng category gốc. Chưa cần enum, tầng cha–con, migration. |

## Bảy dịch vụ cần đối chiếu

| Bí danh Data Review | Nội dung nhận diện | Danh mục đề xuất | Cách giữ đúng ca |
| --- | --- | --- | --- |
| SERVICE-02 | Dạo vườn vùng nước lợ (demo) | N2_EXPERIENCE_GARDEN | Mô tả cùng mã dịch vụ trong manifest gốc; giữ offer theo người |
| SERVICE-05 | Hái trái và làm trà (demo) | N2_EXPERIENCE_GARDEN | Mô tả và ma trận manifest gốc; giữ các giờ vườn hiện có |
| SERVICE-08 | Làm đồ đan và nghe chuyện làng (demo) | N2_EXPERIENCE_CRAFT | Đối chiếu hoạt động thủ công với bản nội dung đã duyệt; giữ giá/phương thức bán |
| SERVICE-11 | Dạo ven biển cùng hộ (demo) | N2_EXPERIENCE_CULTURE | Đối chiếu hướng dẫn tại điểm và điều kiện; giữ slot và từ khóa tên cũ |
| SERVICE-13 | Probe một trong mẫu không có lịch mở gần | N2_EXPERIENCE_GARDEN | Đối chiếu ID/điểm owner trong log Task 1; giữ probe tách riêng |
| SERVICE-14 | Probe một trong mẫu không có lịch mở gần | N2_EXPERIENCE_GARDEN | Tách bằng ID/run marker; có cùng tên không gộp hai bản ghi |
| SERVICE-15 | Probe có slot sau cửa sổ 30 ngày | N2_EXPERIENCE_GARDEN | Đối chiếu future-slot-api.json của Task 1; giữ offset chạy thử ngoài +30 ngày |

Bí danh ở bảng là tham chiếu bản khảo sát, không phải ID để cập nhật API. Đối chiếu ID và người sở hữu trong môi trường thử ở thời điểm cần chuyển. [CSV bảy mục](data/existing-service-reclassification.csv).

**Căn cứ source** categories kiểm kind SERVICE/PRODUCT/CONTENT và code ổn định khi tạo. Backend lọc services theo categoryId, pricingType, participationMode, meals và điểm. Flutter service_group.dart ưu tiên offer rồi regex category, discovery_pages.dart lọc Trải nghiệm trên trang đã đọc. React duyệt profile và offer và quản lý category qua Admin, không suy nhóm theo tên dịch vụ. Các code N2_EXPERIENCE_* có giá trị nhận dạng hiện ngay trong Flutter hiện hữu.

**Kiểm chứng chuyển nhóm sau phê duyệt** ghi ID/phiên bản ban đầu trong checkpoint, kiểm bộ lọc danh mục công khai, tab khách, nhóm Dịch vụ hộ, danh mục Admin, ảnh và chi tiết đơn đã tạo. So hai snapshot booking trước/sau, giữ quote token và lịch sử. Nếu một kiểu probe dùng nhằm kiểm cửa sổ thời gian thì giữ đặc tính slot, không tạo lịch thay để dễ chụp. Kiểm đủ bảy dịch vụ bằng ID thực của môi trường thử, không đánh đồng bảy dịch vụ với bảy hàng sản xuất.

[Mapping CSV](data/taxonomy-map.csv) · [Danh mục dự kiến](data/categories.csv).
