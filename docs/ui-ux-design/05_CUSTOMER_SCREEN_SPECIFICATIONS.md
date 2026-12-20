# Đặc tả màn khách

Mỗi hàng quy định nội dung ưu tiên, hành động và cách tiếp tục khi một điều kiện đổi. Đích điều hướng là mã thiết kế, triển khai sẽ ánh xạ theo [bảng chuyển màn](11_NAVIGATION_AND_SCREEN_MAPPING.md). [Ảnh thiết kế](16_VISUAL_INDEX.md) · [Dữ liệu và API](14_TECHNICAL_IMPACT_AND_IMPLEMENTATION_PLAN.md)

| Mã | Màn, cấu trúc ưu tiên | Hành động chính / phụ | Điều kiện, ngoại lệ và kết quả | Dữ liệu & nghiệm thu |
|---|---|---|---|---|
| C01 | Khám phá · khu vực, tìm, bản đồ, banner, danh mục, việc cần chú ý, hộ/điểm, nhóm khám phá | Tìm / đổi địa phương, danh mục, xem thêm | Trống từng nhóm chỉ hiện ở kết quả. Có lỗi banner vẫn giữ tìm và danh mục | Nguồn home banners, catalog, danh mục, public articles, booking cá nhân. Thứ tự kiểm theo [kiến trúc](04_CUSTOMER_INFORMATION_ARCHITECTURE.md) |
| C02 | Tìm kiếm · ô tên, bộ lọc loại/khu vực, sắp xếp, số kết quả nếu biết, danh sách | Xem kết quả / đặt lại, đổi Bản đồ | Trống có hành động đổi từ khóa. Lỗi giữ query. Chỉ kết hợp lọc trong phạm vi trả về đủ dữ liệu | Các public list, DTO thật. Quay từ bản đồ và chi tiết giữ query, vị trí và bộ lọc |
| C03 | Bản đồ · điểm đã định vị, bản đồ và khung tóm tắt cùng tìm kiếm | Mở thẻ điểm / đổi về danh sách | Thiếu tọa độ vẫn xem qua danh sách. Mở dẫn đường chỉ khi URL hợp lệ. Sơ đồ prototype dùng vị trí minh họa | Tái dùng Map và API tọa độ catalog. Danh sách/bản đồ không hiển thị loại ngoài bộ lọc |
| C04 | Hồ sơ hộ · giới thiệu, địa điểm, ảnh, liên hệ, nhóm dịch vụ và đánh giá | Chọn dịch vụ tại hộ / liên hệ, lọc điểm, đọc đánh giá | Từng hạng mục ghi đúng điểm. Không có ảnh giữ ngữ cảnh bằng nhãn. Vị trí và bộ lọc danh mục được phục hồi | Public household, services, rooms, places, reviews, images. Khách thêm nhiều hạng mục ở cùng nguồn |
| C05 | Điểm phục vụ · tên và hộ quản lý, địa chỉ và hướng đến, nội dung tại điểm | Xem dịch vụ ở điểm / bản đồ, lưu, xem hộ | Ẩn nút đặt trực tiếp khi đối tượng chỉ có chức năng giới thiệu. Hộ có nhiều điểm vẫn ghi đúng điểm | Public place + các nội dung có quan hệ. Thẻ và chi tiết cùng điểm |
| C06 | Chi tiết dịch vụ · loại, nơi, hình, giá/đơn vị, giới hạn, điều kiện | Chọn ngày/giờ phù hợp / hỏi hộ, lưu, xem điểm | Chưa có giờ chuyển Hỏi hộ. Lỗi lịch không mất vị trí. Điều kiện và nơi đón đọc được trước gửi | Public detail, images/rules/slot. Phần tách riêng theo loại dưới bảng |
| C07 | Đặc sản và câu chuyện · hình, thông tin, người/điểm cung cấp | Liên hệ hộ hoặc đọc tiếp / lưu, chia sẻ | Không có mua/giỏ đặt dịch vụ cho đặc sản. Nội dung mở theo ID đúng loại | Public products, articles, share link. CTA phản ánh phạm vi giới thiệu |
| C08 | Sheet chọn · lịch, sức chứa, số khách/số lượng, giá/nhãn điều kiện | Thêm vào giỏ / đổi ngày, hỏi hộ | Hết chỗ, ngày trả trước ngày nhận, nhu cầu vượt giới hạn có lỗi riêng. Sau thêm có thể quay lại ngay nguồn chọn | Public availability/slots và báo giá. Trước giữ chỗ kiểm dữ liệu tươi |
| C09 | Giỏ · nhóm theo hộ, từng mục có điểm, ngày, người, đơn giá/thành tiền/so với cũ | Kiểm tra và gửi / sửa, xóa, chọn tiếp | Liên hệ hợp lệ tự điền, voucher theo phạm vi. Tái kiểm tính đủ và điều kiện khi sửa. Giỏ trống có đường quay lại | Quote theo hộ. Mỗi nhóm hiển thị phí/khoản phải trả đúng nguồn dữ liệu. Chưa có quote chỉ nói tạm tính |
| C10 | Xác nhận và kết quả · điều kiện trước gửi, thông tin liên hệ, mã đơn theo hộ | Gửi giữ chỗ / trở về kiểm tra | Nhóm thành công mở mã thật, nhóm lỗi giữ giỏ. Quá hạn/số chỗ đổi hiện chênh và xin xác nhận lại. Mất phản hồi kiểm thao tác trước gửi lại | Hold với token/idempotency, operation recovery. Không nhân đôi và không tạo đơn từ thêm/quote |
| C11 | Chuyến đi · Cần xử lý, tìm, Sắp tới/Đang đi/Lịch sử, Tất cả đơn trong filter | Mở đúng mã / đổi nhóm, lọc, truy cập yêu cầu | Tối đa một nhóm chính mỗi đơn. Toàn bộ nhóm mở cùng chi tiết. Lỗi/tải không mất tìm kiếm | Booking list, notification, request. Mark số chưa tải thay vì báo kết quả sai |
| C12 | Chi tiết đơn · việc trước, mã, ngày, hạng mục, tiền, tiến trình | CTA tùy quyền và trạng thái / hỗ trợ, đổi lịch, hủy, chứng từ | Nhãn booking, thanh toán, phục vụ, hoàn độc lập. Nêu người cần làm và hạn. Xem [ma trận](10_CROSS_ROLE_STATE_AND_ACTION_MATRIX.md) | Booking detail, allowedActions, fulfillment.actions, payment/outbound. CTA vô hiệu có lý do |
| C13 | Yêu cầu · lý do và giờ mong muốn, lịch cũ và mới, khoản chênh, hạn, phản hồi | Gửi yêu cầu chính thức hoặc đồng ý phương án / xem lại, rút hoặc từ chối theo quyền | Phương án hết hạn đọc được nhưng không chấp nhận. Phụ phí tách khoản chênh; cam kết chỉ đổi sau điều kiện | Schedule request, quote/proposal, điều chỉnh, thanh toán. Giữ đúng mã đơn |
| C14 | Tin nhắn · danh sách/luồng, nội dung/ngữ cảnh đơn, đính kèm | Gửi tin nhắn / mở đơn, gửi yêu cầu chính thức | Phiên hết hạn cho vào đúng ngữ cảnh sau đăng nhập. Upload báo loại/giới hạn hoặc lỗi. Có trạng thái chưa đọc | Chat thread/context, read state và ảnh. Tin nhắn không tạo yêu cầu, giao dịch hay thay đổi đơn |
| C15 | Đã lưu · nhóm loại, nút lưu/bỏ lưu | Mở chi tiết / đổi nhóm hoặc bỏ lưu | Thiết bị có mục đã lưu ổn định, nội dung đã ẩn chuyển trạng thái không khả dụng | Tái dùng SavedCatalog và liên kết công khai. Bỏ lưu phản hồi ngay |
| C16 | Cá nhân, đăng nhập/đăng ký/sửa hồ sơ/hỗ trợ · thông tin tài khoản | Sửa hoặc đăng nhập / đổi mật khẩu, đăng ký hộ, hỗ trợ | Báo lỗi từng trường và lỗi kết nối riêng. Giữ ngữ cảnh quay lại, mật khẩu không lưu nháp | Auth, hồ sơ, luồng tham gia hộ. Không thêm phương thức xác thực |
| C17 | Thông báo/phản ánh/đánh giá · ngữ cảnh gốc và quyền | Mở đơn/đối tượng, gửi phản ánh hoặc đánh giá / lịch sử | Khóa thông tin đối tượng khi mở từ chi tiết. Phân biệt phản ánh chung, tranh chấp chính thức và duyệt đánh giá | Notifications, complaints, fulfillment dispute, review. Một mã liên vai |

### Nội dung theo loại ở C06/C07

| Loại | Thứ tự đọc | Chọn và giá |
|---|---|---|
| Phòng lưu trú | Hình phòng, khách tối đa, tiện nghi, điểm ở, giờ nhận trả | Chọn ngày ở, số khách, tính theo đêm và khoảng lưu trú |
| Bữa ăn | Điểm ăn, khung ăn, hộ lên món hoặc menu thật, lưu ý dị ứng | Chọn giờ ăn, số người, món/phần thêm ở mode MENU, ghi chú hợp lệ |
| Trải nghiệm | Thời lượng, nơi gặp, điều kiện tham gia, mức phù hợp theo công bố | Chọn lịch trải nghiệm, khách, đơn vị giá đúng offer |
| Thuê phương tiện | Loại phương tiện, nơi nhận/trả, điều kiện đã công bố, nếu có đồ dùng tương ứng | Chọn thời gian thuê. Hiện số chiếc/giờ/chuyến theo offer; trống nếu chưa có đúng loại |
| Hướng dẫn | Điểm gặp, nội dung và khung giờ, điều kiện nếu có | Chọn lịch hướng dẫn theo dữ liệu. Câu chuyện văn hóa ở mục riêng |
| Gói kết hợp | Nội dung bao gồm/loại trừ, nơi, thời lượng, số người hợp lệ | Chọn lịch của gói, giá theo gói. Một offer giá cố định không tự sinh các hạng mục con |
| Sản phẩm | Ảnh, mô tả, người cung cấp, thông tin liên hệ | Giới thiệu/liên hệ. Giá tham khảo chỉ nếu có nguồn công khai |

Mẫu Thuê xe và Hướng dẫn trong prototype dùng trạng thái trống vì fixture không xác nhận được dịch vụ được phân loại đúng. Đặc tả trên dùng khi có dữ liệu đúng nhóm.
