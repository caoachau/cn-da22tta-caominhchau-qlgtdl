# Kiểm chứng taxonomy Task 2

Đã tạo chín danh mục qua API Admin. Bảy danh mục dùng kind `SERVICE`, hai danh mục đặc sản dùng kind `PRODUCT`. Cả chín danh mục xuất hiện trong API công khai. React Admin hiển thị mục `N2_EXPERIENCE_CRAFT` sau đăng nhập. [Ảnh danh mục Admin](admin-taxonomy.png)

| Nhóm | Mã | Nguồn nhận diện trong ứng dụng hiện tại |
|---|---|---|
| Ẩm thực | N2_DINING_HOME, N2_DINING_MENU | Offer có `mealMode`, giữ các mode HOST_CHOICE và MENU |
| Trải nghiệm | N2_EXPERIENCE_GARDEN, N2_EXPERIENCE_CRAFT, N2_EXPERIENCE_CULTURE | Code danh mục khớp từ khóa experience trong Flutter |
| Gói một suất | N2_PACKAGE_SESSION | Offer có `pricingType=FIXED_PACKAGE` |
| Bổ trợ tại điểm | N2_SUPPORT_SESSION | Nhóm dịch vụ khác theo bộ phân loại hiện có |
| Đặc sản | N2_LOCAL_FOOD, N2_LOCAL_CRAFT | Danh mục PRODUCT và API giới thiệu liên hệ |

Đã đối chiếu 59 dịch vụ công khai qua API với code danh mục, owner, ID offer, giá và quy tắc phân nhóm đọc từ source Flutter chốt. Dịch vụ H12-S02 giữ trạng thái chờ duyệt, 63 offer được xác minh trong phạm vi hộ, gồm offer của dịch vụ đang chờ. [Kết quả đối chiếu](validation-verification.json)

## Bảy dịch vụ từ lượt trước

| Bí danh | ID lịch sử trong manifest cũ | Owner lịch sử | Kết quả |
|---|---:|---:|---|
| SERVICE-02 | 2 | 1 | PASS API, N2_EXPERIENCE_GARDEN, revision 38 |
| SERVICE-05 | 5 | 2 | PASS API, N2_EXPERIENCE_GARDEN, revision 39 |
| SERVICE-08 | 8 | 3 | PASS API, N2_EXPERIENCE_CRAFT, revision 40 |
| SERVICE-11 | 11 | 4 | PASS API, N2_EXPERIENCE_CULTURE, revision 41 |
| SERVICE-13 | 13 | 1 | PASS API, N2_EXPERIENCE_GARDEN, revision 42 |
| SERVICE-14 | 14 | 1 | PASS API, N2_EXPERIENCE_GARDEN, revision 43 |
| SERVICE-15 | 15 | 1 | PASS API, N2_EXPERIENCE_GARDEN, revision 44, có lịch probe ngoài 30 ngày |

Xác minh ID, owner, manifest, run marker, và khung 61 của probe 15 trước khi dùng API revision → gửi → Admin duyệt. Đọc lại danh mục từ API hộ, Admin và công khai. Dấu băm bốn tập dữ liệu offer, lịch, giá theo lịch và snapshot hạng mục đơn trùng trước/sau. Các ID chỉ có nghĩa trong schema NepQuality cô lập. [Kết quả khám phá schema](validation-legacy-discovery.json) · [JSON tái phân loại](validation-legacy-reclassification.json) · [Manifest NepQuality](../docs/product-review/evidence/release-2026-12-16/demo-manifest.json)
