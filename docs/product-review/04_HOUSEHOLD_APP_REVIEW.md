# 04. Rà soát Flutter hộ dân

Ứng dụng hộ dùng phiên và phân quyền chung với backend. Nav tại cổng hộ là **Tổng quan**, **Đơn đặt**, **Lịch**, **Dịch vụ**, **Quản lý**. Một số màn thao tác mở theo từng đối tượng, vì vậy tên đơn/điểm và trạng thái trở thành thông tin cần đọc trước. [Mã workspace hộ](../../frontend/mobile-app/tourism_ui/lib/src/live/host_workspace.dart)

| Màn chính | Thao tác và tình trạng | Hạn chế |
|---|---|---|
| Tổng quan | Mở được với hộ đã duyệt, nhóm việc cần phản hồi, lịch đón và thao tác điều hướng. | Nhiều luồng cần sang trang riêng. Nhóm đón khách hôm nay/ngày mai có thể gồm đơn bắt đầu trước khoảng ngày nếu còn giao lịch. Mã UX-03 có ảnh và JSON đối chứng. |
| Đơn đặt | Có danh sách đơn, yêu cầu, lọc và tạo đơn trực tiếp. API đã kiểm booking online/mixed, offline, xác nhận, lưu đúng giá và đối chiếu với khách/Admin. | Màn đơn dài khi vừa có phục vụ, tiền, hủy, lịch sử và phản ánh. |
| Lịch | Xem lịch phục vụ và lối sang khung giờ, tài nguyên, lịch chặn. API slot công khai mở được và có hồi quy giữ cam kết. | Dữ liệu mẫu có ít sự kiện. Chưa là nghiệm thu mọi bộ lọc và trường tháng/tuần trên điện thoại thật. |
| Dịch vụ | Quản lý điểm, phòng, trải nghiệm, món, sản phẩm, ảnh và trạng thái. Duyệt phiên bản đã kiểm ở Admin. | Hộ mới phải hiểu điểm, nội dung được duyệt, cách bán và lịch mở là các đối tượng riêng. Chưa dùng mọi nhánh biểu mẫu qua Flutter. |
| Quản lý | Có tài chính và giải ngân, hợp tác, biên nhận theo kỳ, báo cáo, Voucher, nội dung địa phương, cài đặt và hướng dẫn. | Dòng tiền Mock cần nhãn nguồn rõ. Những chức năng dùng ít có thể nằm sâu trong menu. |

Trong case kích hoạt hợp tác, hộ đã nhận điều khoản, gửi tài khoản, được Admin xác minh và thanh toán Mock kỳ đầu. Màn báo cáo và bảng kê tải từ API. Ca nợ, bù trừ và giải ngân là nghiệp vụ Mock. Chưa thử chuyển tiền trên kênh ngân hàng. [Ảnh hộ](evidence/SCREEN_INDEX.md#hộ-dân) · [Đối chứng vai](evidence/json/cross-role.json)

Lượt walkthrough chụp màn trống khi dữ liệu không có và màn có dữ liệu khi đi qua tab chính. Các biểu mẫu ghi hồ sơ/lịch/chứng từ có trạng thái gửi, xác nhận và thông báo lỗi theo mã. Test hồi quy dùng dữ liệu riêng kiểm form, quyền, sai phiên bản và cạnh tranh tài nguyên. Chưa kiểm ngắt mạng ở mọi thao tác và độ dễ dùng qua phỏng vấn thực địa. [Tổng hợp test](11_TEST_RESULTS.md)
