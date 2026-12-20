# Vấn đề đã xử lý và ảnh trước–sau V2

Đối chiếu hai vòng thiết kế. Bên trái là ảnh prototype V1 đã bàn giao, bên phải là ảnh prototype V2. Dữ liệu thể hiện trong ảnh dùng để đọc bố cục và hành vi mẫu.

| Nhóm | Vấn đề ở V1 | V2 và phần cần xem |
|---|---|---|
| Khám phá, hộ và điểm | Ít ngữ cảnh ảnh/hộ; thẻ nhóm và điểm chưa đồng đều | Banner có trọng tâm hộ, thẻ có ảnh và metadata, hồ sơ lọc theo loại, dịch vụ gắn đúng điểm theo demo có sẵn |
| Chi tiết công khai | Giá và điều kiện quan trọng phải mở sâu | Đưa giá, đơn vị, sức chứa, thời lượng và giờ lên phần đầu. Đặc sản giữ liên hệ |
| Giỏ | Giá đổi và mất phản hồi mới mô tả một phần | Tạm tính từng hộ và cả giỏ, sửa đúng dòng, voucher riêng, reset xác nhận, đối chiếu trước khi thử lại |
| Chuyến đi và đơn khách | Một số thẻ ưu tiên mã hoặc nhãn. Trạng thái chủ yếu đổi tên | Ưu tiên tên/nơi/lịch/số khách, mở đúng ID. Thanh toán, đổi lịch, kết quả, tiền hoàn có khối riêng |
| Tổng quan hộ | Header còn Cài đặt và chưa có đường thông báo. Trạng thái hết hạn gộp | Tin nhắn và Thông báo. Việc hộ theo hạn, tách sắp hết/hết hạn, đích cấu hình trong Quản lý |
| Dịch vụ và form hộ | Nhóm mở thẳng một màn mẫu. Media và trường chi tiết còn ít | Danh sách theo nhóm có tìm/lọc; biểu mẫu tiến triển theo loại, nhiều ảnh/bìa/thứ tự, menu, lỗi giữ thông tin |
| Tiến độ và lịch | Điều kiện ít trạng thái, tháng chưa có ngày thật | Sáu trạng thái, lối mở đúng điều kiện; lịch phục vụ/mở bán có ngày thật và danh sách, sức chứa và tạm ngưng |
| Đơn hộ | Mã đơn mặc định thay cho ngữ cảnh. Hành động/khối theo trạng thái chưa rõ | Lối vào mang ID, hiển thị nhận/từ chối và kết quả; ca đến trễ, vắng, một phần và tranh chấp |
| Kinh doanh | Nguồn tổng hợp có số mẫu 0 khó duyệt | Hai nguồn có số thiết kế khác 0, đồ thị, kỳ và mốc số dư, tách chứng từ và công nợ |

**27 cặp so sánh**, **67 ảnh V2** và **11 wireframe**. Các màn chưa có ảnh V1 tương ứng nằm trong danh sách ảnh bổ sung.

| Màn | Ảnh đặt cạnh | Ảnh gốc | Thay đổi chính |
|---|---|---|---|
| Khám phá | [Trước–sau](images/comparisons/c-home.png) | [V1](images/v1/c-home.png) · [V2](images/ui/c-home.png) | Banner dẫn tới hộ và thẻ nhóm có ảnh |
| Hồ sơ hộ | [Trước–sau](images/comparisons/c-house.png) | [V1](images/v1/c-house.png) · [V2](images/ui/c-house.png) | Nhóm có ảnh, giá, nơi phục vụ và nút chọn nhanh |
| Lưu trú | [Trước–sau](images/comparisons/c-room.png) | [V1](images/v1/c-room.png) · [V2](images/ui/c-room.png) | Giờ nhận/trả, giá đêm và số khách ở đầu |
| Ẩm thực | [Trước–sau](images/comparisons/c-food.png) | [V1](images/v1/c-food.png) · [V2](images/ui/c-food.png) | Khung ăn và cách lên món rõ trước khi chọn |
| Trải nghiệm | [Trước–sau](images/comparisons/c-experience.png) | [V1](images/v1/c-experience.png) · [V2](images/ui/c-experience.png) | Nơi đón, số khách và thời lượng ngay đầu |
| Gói | [Trước–sau](images/comparisons/c-package.png) | [V1](images/v1/c-package.png) · [V2](images/ui/c-package.png) | Giá gói và điều kiện tham gia |
| Đặc sản | [Trước–sau](images/comparisons/c-product.png) | [V1](images/v1/c-product.png) · [V2](images/ui/c-product.png) | Giới thiệu và liên hệ hộ |
| Giỏ nhiều hạng mục | [Trước–sau](images/comparisons/c-cart-mixed.png) | [V1](images/v1/c-cart-filled.png) · [V2](images/ui/c-cart-mixed.png) | Tạm tính toàn giỏ và hộ, sửa từng mục |
| Giỏ nhiều hộ | [Trước–sau](images/comparisons/c-cart-two-houses.png) | [V1](images/v1/c-cart-two-houses.png) · [V2](images/ui/c-cart-two-houses.png) | Gửi và kiểm độc lập, xem nhóm còn lại |
| Báo giá đổi | [Trước–sau](images/comparisons/c-quote-changed.png) | [V1](images/v1/c-cart-reprice.png) · [V2](images/ui/c-quote-changed.png) | Giá cũ/mới, chênh và xác nhận lại |
| Chuyến đi | [Trước–sau](images/comparisons/c-trips.png) | [V1](images/v1/c-trips.png) · [V2](images/ui/c-trips.png) | Tên dịch vụ, hộ, lịch, số khách và việc đúng vai |
| Chờ thanh toán | [Trước–sau](images/comparisons/c-order-advance.png) | [V1](images/v1/c-order-state-advance.png) · [V2](images/ui/c-order-advance.png) | Tổng, đã trả, còn lại và hạn ở đầu |
| Đổi lịch | [Trước–sau](images/comparisons/c-order-change.png) | [V1](images/v1/c-order-state-change.png) · [V2](images/ui/c-order-change.png) | Lịch cũ/mới, chênh tiền, hạn và điều kiện |
| Bổ sung dịch vụ | [Trước–sau](images/comparisons/c-order-addon.png) | [V1](images/v1/c-order-state-addon.png) · [V2](images/ui/c-order-addon.png) | Hạng mục mới, giá, ảnh hưởng đến cam kết |
| Đang phục vụ | [Trước–sau](images/comparisons/c-order-service.png) | [V1](images/v1/c-order-state-service.png) · [V2](images/ui/c-order-service.png) | Kết quả từng hạng mục thay cho bố cục chung |
| Chờ hoàn | [Trước–sau](images/comparisons/c-order-refund.png) | [V1](images/v1/c-order-state-refund.png) · [V2](images/ui/c-order-refund.png) | Ba khoản được duyệt, đã hoàn và còn hoàn |
| Hoàn thành | [Trước–sau](images/comparisons/c-order-done.png) | [V1](images/v1/c-order-state-done.png) · [V2](images/ui/c-order-done.png) | Kết quả và đánh giá đứng trước |
| Tổng quan hộ | [Trước–sau](images/comparisons/h-home.png) | [V1](images/v1/h-home.png) · [V2](images/ui/h-home.png) | Tin nhắn, thông báo và việc có hạn |
| Dịch vụ | [Trước–sau](images/comparisons/h-services.png) | [V1](images/v1/h-services.png) · [V2](images/ui/h-services.png) | Nhóm dẫn tới danh sách tương ứng |
| Danh sách dịch vụ nhóm Ẩm thực | [Trước–sau](images/comparisons/h-service-list-two.png) | [V1](images/v1/h-services.png) · [V2](images/ui/h-service-list-two.png) | Có hai nội dung và trạng thái khác nhau trong tình huống mẫu |
| Biểu mẫu ẩm thực | [Trước–sau](images/comparisons/h-editor-menu.png) | [V1](images/v1/h-editor-menu.png) · [V2](images/ui/h-editor-menu.png) | Nhiều ảnh, ảnh bìa, thứ tự và trường theo thực đơn |
| Mở bán | [Trước–sau](images/comparisons/h-service-detail.png) | [V1](images/v1/h-service-detail.png) · [V2](images/ui/h-service-detail.png) | Mỗi điều kiện có trạng thái và đích |
| Lịch phục vụ tháng | [Trước–sau](images/comparisons/h-calendar-month.png) | [V1](images/v1/h-calendar.png) · [V2](images/ui/h-calendar-month.png) | Ngày thực và sự kiện đúng ngày chọn |
| Lịch mở bán | [Trước–sau](images/comparisons/h-calendar-selling.png) | [V1](images/v1/h-calendar-selling.png) · [V2](images/ui/h-calendar-selling.png) | Sức chứa, đã đặt, đang giữ, còn lại |
| Đơn đặt | [Trước–sau](images/comparisons/h-orders.png) | [V1](images/v1/h-orders.png) · [V2](images/ui/h-orders.png) | Nhóm công việc và mã đúng booking |
| Chi tiết đơn hộ | [Trước–sau](images/comparisons/h-order-host.png) | [V1](images/v1/h-order.png) · [V2](images/ui/h-order-host.png) | Đơn mới có khách, giờ, điểm, chấp nhận hoặc từ chối |
| Tiền và kinh doanh | [Trước–sau](images/comparisons/h-money.png) | [V1](images/v1/h-money.png) · [V2](images/ui/h-money.png) | Hai nguồn, kỳ và mốc đã nhận/chờ nhận |

## Ảnh và wireframe bổ sung

| Mã màn/tình huống | Loại |
|---|---|
| [c-cart-mixed](images/ui/c-cart-mixed.png) | ui |
| [c-cart-two-houses](images/ui/c-cart-two-houses.png) | ui |
| [c-quote-changed](images/ui/c-quote-changed.png) | ui |
| [c-unknown](images/ui/c-unknown.png) | ui |
| [h-calendar-month](images/ui/h-calendar-month.png) | ui |
| [h-calendar-selling](images/ui/h-calendar-selling.png) | ui |
| [h-service-list](images/ui/h-service-list.png) | ui |
| [h-draft-offline](images/ui/h-draft-offline.png) | ui |
| [h-editor-menu](images/ui/h-editor-menu.png) | ui |
| [h-service-in-review](images/ui/h-service-in-review.png) | ui |
| [h-service-list-two](images/ui/h-service-list-two.png) | ui |
| [h-money](images/ui/h-money.png) | ui |
| [c-order-host](images/ui/c-order-host.png) | ui |
| [c-order-advance](images/ui/c-order-advance.png) | ui |
| [c-order-balance](images/ui/c-order-balance.png) | ui |
| [c-order-upcoming](images/ui/c-order-upcoming.png) | ui |
| [c-order-arrive](images/ui/c-order-arrive.png) | ui |
| [c-order-service](images/ui/c-order-service.png) | ui |
| [c-order-partial](images/ui/c-order-partial.png) | ui |
| [c-order-late](images/ui/c-order-late.png) | ui |
| [c-order-noShow](images/ui/c-order-noShow.png) | ui |
| [c-order-complete](images/ui/c-order-complete.png) | ui |
| [c-order-done](images/ui/c-order-done.png) | ui |
| [c-order-cancel](images/ui/c-order-cancel.png) | ui |
| [c-order-cancelled](images/ui/c-order-cancelled.png) | ui |
| [c-order-expired](images/ui/c-order-expired.png) | ui |
| [c-order-refund](images/ui/c-order-refund.png) | ui |
| [c-order-refunded](images/ui/c-order-refunded.png) | ui |
| [c-order-change](images/ui/c-order-change.png) | ui |
| [c-order-addon](images/ui/c-order-addon.png) | ui |
| [c-order-dispute](images/ui/c-order-dispute.png) | ui |
| [c-order-completedRefund](images/ui/c-order-completedRefund.png) | ui |
| [h-home-apply](images/ui/h-home-apply.png) | ui |
| [h-home-pending](images/ui/h-home-pending.png) | ui |
| [h-home-changes](images/ui/h-home-changes.png) | ui |
| [h-home-activation](images/ui/h-home-activation.png) | ui |
| [h-home-empty](images/ui/h-home-empty.png) | ui |
| [h-home-draft](images/ui/h-home-draft.png) | ui |
| [h-home-expiring](images/ui/h-home-expiring.png) | ui |
| [h-home-expired](images/ui/h-home-expired.png) | ui |
| [h-order-host](images/ui/h-order-host.png) | ui |
| [h-order-upcoming](images/ui/h-order-upcoming.png) | ui |
| [h-order-service](images/ui/h-order-service.png) | ui |
| [h-order-partial](images/ui/h-order-partial.png) | ui |
| [h-order-late](images/ui/h-order-late.png) | ui |
| [h-order-noShow](images/ui/h-order-noShow.png) | ui |
| [h-order-change](images/ui/h-order-change.png) | ui |
| [h-order-addon](images/ui/h-order-addon.png) | ui |
| [h-order-cancel](images/ui/h-order-cancel.png) | ui |
| [h-order-dispute](images/ui/h-order-dispute.png) | ui |
| [c-home](images/ui/c-home.png) | ui |
| [c-house](images/ui/c-house.png) | ui |
| [c-place](images/ui/c-place.png) | ui |
| [c-room](images/ui/c-room.png) | ui |
| [c-food](images/ui/c-food.png) | ui |
| [c-experience](images/ui/c-experience.png) | ui |
| [c-package](images/ui/c-package.png) | ui |
| [c-product](images/ui/c-product.png) | ui |
| [c-trips](images/ui/c-trips.png) | ui |
| [h-home](images/ui/h-home.png) | ui |
| [h-services](images/ui/h-services.png) | ui |
| [h-service-detail](images/ui/h-service-detail.png) | ui |
| [h-orders](images/ui/h-orders.png) | ui |
| [h-slot](images/ui/h-slot.png) | ui |
| [h-alerts](images/ui/h-alerts.png) | ui |
| [h-messages](images/ui/h-messages.png) | ui |
| [c-home](images/wireframes/c-home.png) | wireframes |
| [c-house](images/wireframes/c-house.png) | wireframes |
| [c-trips](images/wireframes/c-trips.png) | wireframes |
| [c-order](images/wireframes/c-order.png) | wireframes |
| [h-home](images/wireframes/h-home.png) | wireframes |
| [h-service-list](images/wireframes/h-service-list.png) | wireframes |
| [h-editor](images/wireframes/h-editor.png) | wireframes |
| [h-service-detail](images/wireframes/h-service-detail.png) | wireframes |
| [h-calendar](images/wireframes/h-calendar.png) | wireframes |
| [h-order](images/wireframes/h-order.png) | wireframes |
| [h-money](images/wireframes/h-money.png) | wireframes |
| [h-calendar-large](images/ui/h-calendar-large.png) | ui |

[Manifest ảnh và mã băm](evidence/visual-v2-manifest.json) · [Kết quả kiểm tra](05_KIEM_TRA_HANH_TRINH.md)
