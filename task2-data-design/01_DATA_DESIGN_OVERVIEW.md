# Phương án bộ dữ liệu du lịch cộng đồng Nếp.

**Mốc thiết kế** 027b7731e865b58c7c82e59c49cc62bcb59501a4. **Phiên bản** nep-t2-design-v1 ngày 2026-12-16. Căn cứ báo cáo Nep-Task2-Data-Review, OpenAPI và mã nguồn ở mốc nghiệm thu.

Phương án dùng khu vực Trà Vinh cũ làm bối cảnh, chờ chủ dự án phê duyệt. Tên khu vực du lịch, địa danh và đơn vị hành chính có nguồn. Hộ, điểm hẹn, giá, menu, lịch, đơn, tài khoản và đánh giá trong các bảng đều là mô phỏng. Không dùng địa chỉ nhà dân hoặc tài khoản thật. Bảng chuẩn bị dữ liệu là kế hoạch có mối quan hệ rõ, cần phân giải và kiểm API trước khi dùng ở môi trường thử.

| Mục tiêu | Phân bổ thiết kế |
|---|---:|
| Hộ / điểm / phòng | 12 / 18 / 16 |
| Ẩm thực / trải nghiệm / gói một suất / bổ trợ | 18 / 24 / 12 / 6 |
| Offer / món theo menu | 63 / 27 |
| Sản phẩm / bài viết / banner | 20 / 16 / 5 |
| Tài nguyên / khung giờ / đơn | 16 / 240 / 60 |
| Khách thử / đơn trực tiếp | 15 / 6 |
| Shot list ảnh cần chuẩn bị | 285 |

Các mức công bố khác nhau là chủ đích. H11 chờ duyệt, H12 chưa mở bán, H09 gần hạn, H10 chỉ có dữ liệu hoạt động lịch sử sau khi hết hạn. Gói giá cố định là một suất. Giỏ nhiều mục giữ công suất riêng theo từng item một hộ.

[Manifest](data/manifest.json) · [Phân bổ theo hộ](data/household-allocation.csv) · [ERD bộ demo](DEMO_ERD.md) · [Các quyết định cần duyệt](15_OPEN_DECISIONS.md).

**Cách đọc bảng** Mã bên ngoài payload là khóa tham chiếu của bộ thiết kế. API tạo ID thật/test bằng lệnh hợp lệ và trả về cho checkpoint. Các bảng CSV và JSON có cùng số hàng và cột. Nội dung pending phải giữ ở lớp biên tập hoặc checkpoint phù hợp, chưa có ảnh/tài khoản hay DB đã nạp.
