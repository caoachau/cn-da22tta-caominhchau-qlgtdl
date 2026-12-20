# 09. Đánh giá UI/UX

Rà soát bằng trình duyệt Chrome với dữ liệu thử và đọc mã hiển thị. Ảnh giữ nguyên toàn bộ vùng nhìn của ứng dụng ở thời điểm chụp. Đánh giá ra quyết định dựa trên luồng thực tế và cách người dùng đọc nội dung. Các ảnh màn hình nhỏ và tablet Web chỉ mô phỏng kích thước hiển thị. [Chỉ mục ảnh](evidence/SCREEN_INDEX.md)

## Nhận diện và điều hướng

| Ứng dụng | Quan sát | Tác động và ưu tiên |
|---|---|---|
| Khách | Logo Nếp, màu xanh và các nhãn Khám phá, Chuyến đi, Cá nhân nhất quán ở vỏ chính. Trang chi tiết và biểu mẫu mở toàn màn hình với điều hướng quay lại. CTA phòng và tiêu đề màn tiếp theo dùng các từ **Đặt ngay** và **Chọn lịch ở**. | Người mới có thể nghĩ bấm **Đặt ngay** là tạo đơn, dù bước đầu chỉ chọn lịch. Giải thích trên CTA hoặc thống nhất từ ngữ. [Chi tiết phòng](evidence/screens/customer/PR-01a-cta-dat-ngay.png) · [Chọn lịch](evidence/screens/customer/PR-01b-chon-lich-o.png) |
| Khách | Chuyến đi mở vào **Cần xử lý**. Có chuyến xác nhận vẫn thấy nhóm hiện tại trống. Người dùng phải chọn **Sắp tới** hoặc xem tất cả. | Ưu tiên rõ việc còn phải làm, nhưng giảm tình huống người dùng hiểu đơn đã biến mất. [Màn ban đầu](evidence/trace/PR-02/test-failed-1.png) · [Đơn hiện trong Sắp tới](evidence/screens/customer/PR-02a-sap-toi.png) |
| Khách | Chỉnh sửa hồ sơ có một nút lưu, bỏ footer trong lúc điền, trả về màn chính sau khi lưu. | Có quãng chuyển rõ ràng nếu nhìn thấy nút quay lại và tiêu đề. Từng màn con nên cho biết đường quay về và báo đã lưu. [Form](evidence/screens/customer/PR-03a-chinh-sua.png) · [Quay lại Chuyến đi](evidence/screens/customer/PR-03b-quay-ve-chuyen-di.png) |
| Hộ | Tổng quan đến các nhóm **Đơn đặt**, **Lịch**, **Dịch vụ**, **Quản lý**. Điểm phục vụ, dịch vụ và lịch là ba cấp thao tác. | Hộ ít kinh nghiệm dễ dừng ở bước lưu dịch vụ mà chưa mở bán. Ưu tiên hành động tiếp theo ở đúng bối cảnh, giữ tên điểm và dịch vụ ở đầu màn hình. [Lịch](evidence/screens/household/h03.png) · [Dịch vụ](evidence/screens/household/h04.png) |
| Hộ | Nhóm **Đón khách hôm nay và ngày mai** hiện cả lượt ngày 13/12 vào ngày 15/12 vì thời gian lưu trú giao với khoảng ngày. | Danh sách cần phân biệt khách mới đến và khách đang ở. [Ảnh tổng quan](evidence/screens/household/h10-phone-overview.png) · [API cùng khoảng lọc](evidence/json/host-overlapping-arrivals.json) |
| Hộ | Chi tiết đơn có nhiều nhóm như phục vụ, điều chỉnh, tài chính, hỗ trợ và lịch sử. Tổng quan báo cáo/chi phí và bảng giải ngân ở menu Quản lý. | Hành động theo trạng thái hiện tại cần nổi bật hơn chi tiết tra cứu. Nên để thông tin đã thu, chờ chốt và đã chi khác nhau về nhãn. [Chi tiết đơn](evidence/screens/household/09-dc-000005.png) · [Tài chính hộ](evidence/screens/household/h08.png) |
| Admin | Sidebar phân điều hướng nghiệp vụ và tài chính. Nhóm tài chính có đến 13 mục. Màn báo cáo, đối soát, giao dịch và quyết toán mỗi nơi dùng bộ lọc riêng. | Máy bàn dễ chuyển tác vụ, nhưng người trực đối soát phải học tên nhiều màn và nhập lại cùng một mã. Nên có lối đi từ đơn đến chứng từ liên quan. [Đơn đặt](evidence/screens/admin/m-07-bookings.png) · [Quyết toán](evidence/screens/admin/f-03-finance-settlements.png) · [Đối soát](evidence/screens/admin/f-07-finance-reconcile.png) |

## Màn hình nhỏ và trợ năng

- Walkthrough dùng vùng nhìn 430×1040 cho hai Flutter và 1490×1040 cho Admin. Lượt bổ sung chụp tablet 768×1024 và điện thoại 390×844. Phiên bản Flutter có semantics; Playwright tương tác được với vai trò, nhãn và với trường nhập, tuy một số nút kết xuất qua cuộn. [Kết quả kích thước](evidence/json/responsive-browser-capture.json)
- Một ảnh không xác nhận được chất lượng toàn bộ trang cuộn. Chưa kiểm bàn phím thật, TalkBack, VoiceOver, cỡ chữ hệ thống 200%, vùng chạm trên APK và độ tương phản bằng phép đo.
- Để giảm thao tác, giữ trạng thái, hành động tiếp theo và giờ liên quan ở vùng nhìn đầu tiên. Giữ nguyên thuật ngữ nghiệp vụ trên cùng một luồng, nhất là các cặp **Xác nhận đến**, **Đã phục vụ** và **Hoàn thành đơn**.
- Loading, rỗng, lỗi và thử lại có thể được triển khai chung ở form/list nhưng nhánh thực tế lệ thuộc từng API. Ưu tiên kiểm lỗi mất mạng khi lưu, nhấn hai lần, đã đọc/chưa đọc, và đường quay lại giữa các bước thường dùng.

[Đăng ký lỗi và khoảng trống](10_BUG_AND_GAP_REGISTER.md) · [Cải tiến đề xuất](12_PROPOSED_IMPROVEMENTS.md)
