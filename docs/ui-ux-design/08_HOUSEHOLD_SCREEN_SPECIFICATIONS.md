# Đặc tả màn hộ

| Mã | Màn và nội dung trước | Việc chính / phụ | Ngoại lệ và phản hồi | Dữ liệu & nghiệm thu |
|---|---|---|---|---|
| H01 | Cổng gia nhập · mục tiêu, bước, ai đang xử lý | Mở đúng bước / xem hướng dẫn | Vãng lai xác thực, khách đã có hồ sơ mở bản của mình | Auth và hồ sơ hộ. Vai xác định theo quyền API |
| H02 | Biểu mẫu hộ+điểm · tên, mô tả, địa chỉ, liên hệ, hình | Xem lại / lưu nháp hợp lệ, quản ảnh | Địa chỉ theo danh mục đang dùng. Khi chưa gửi, giữ dữ liệu trong phiên; tải lại dùng bản đã lưu nếu có | Household/profile, places, upload/media, revision. Lỗi chỉ rõ ảnh/trường |
| H03 | Duyệt · bản gửi và ghi chú | Gửi xét duyệt hoặc sửa phần thiếu / xem phiên bản | Chờ duyệt hiện người xử lý. Bản công khai và bản đang sửa có nhãn riêng | Household submissions/revisions. Làm mới sau tín hiệu duyệt |
| H04 | Hợp tác · thỏa thuận, tài khoản, kỳ, phí, hạn và quyền | Hoàn tất bước còn thiếu / chứng từ, gia hạn | Đã duyệt chưa kích hoạt, chờ xác minh, kỳ hết hạn và điều kiện API khác. Đơn đã có mở theo quyền | Cooperation, agreement, payout account, invoices. Tách trạng thái hợp tác và thanh toán |
| H05 | Tổng quan thích ứng · việc của hộ, khách và quản lý | Mở việc tiếp theo / lịch, ghi đơn, khoản nhận | Hộ mới ưu tiên thiết lập. Hộ hoạt động tính việc theo dữ liệu. Chờ khách/Admin không đếm là việc hộ | Dashboard/agenda, booking, request, cooperation. Kiểm tám tình trạng dưới bảng |
| H06 | Dịch vụ · sáu nhóm, tìm/lọc, điểm và đồ dùng hỗ trợ | Tạo nội dung / mở danh sách theo loại, tạo điểm | Không có loại thì hiện bước đầu, truyền điểm đang xem | Owned listing, categories, places/resources. Phân theo loại kinh doanh |
| H07 | Biểu mẫu thích ứng · thông tin công khai và cách phục vụ | Xem lại trước gửi / giữ nháp tiếp tục, quản ảnh | Tối thiểu hai bề mặt form và xem lại khi hợp lý. Cảnh báo phiên bản xung đột, tệp lỗi | Resources, offers, media, revisions. Không hỏi field không áp dụng |
| H08 | Xem trước, gửi duyệt và lịch sử | Gửi Nếp. xét duyệt / sửa hoặc xem phiên bản | Trả về đúng tiến độ. Mở bản đã công khai khi có. Sửa bị từ chối theo ghi chú | Submissions và revisions. Mọi đối tượng giữ đúng ID |
| H09 | Chi tiết tiến độ mở bán · các điều kiện cần có | Đi tới điều kiện thiếu / xem công khai, tạm ngưng, lịch sử | Phòng và dịch vụ áp dụng khác nhau, đặc sản chỉ công khai. Server quyết định có thể đặt | Cấu hình nghiệp vụ, trạng thái duyệt, hợp tác, offer, lịch. Có chỉ dẫn đúng dịch vụ/điểm |
| H10 | Lịch phục vụ · khách, đơn, việc theo ngày/tuần/tháng | Mở hạng mục/đơn / lọc, ghi đơn trực tiếp | Hôm nay: đến/ở/trả độc lập. Khi cuộn chọn ngày giữ bộ lọc. Giữ chi tiết đơn có thay đổi | Workspace agenda. Cùng H13 từ các điểm vào |
| H11 | Lịch mở bán · khung, phòng, sức chứa/tài nguyên, đồ dùng, tạm ngưng | Thêm/sửa khung / lọc, xem chi tiết, đóng hoặc tạm ngưng | Xung đột theo dữ liệu hệ thống. Có cam kết thì nêu ảnh hưởng. Phân biệt đóng/hủy/lưu trữ | Calendar, availability, public slot. Ngày/tuần/tháng thích hợp màn nhỏ |
| H12 | Đơn đặt · nhóm công việc và lọc nguồn/điểm/dịch vụ | Mở đúng đơn hoặc ghi trực tiếp / yêu cầu, tìm | Một nhóm chính, có việc chờ hộ ưu tiên, bộ lọc giữa trang ổn định. Cảnh báo lọc theo dữ liệu đã tải nếu thiếu API | Booking list, schedule requests. Xem quy tắc luồng |
| H13 | Chi tiết đơn hộ · khách, thời gian, người, nơi, hạng mục, việc kế | Xác nhận/đón/ghi kết quả theo quyền / trao đổi, hủy, điều chỉnh, tiền | Giữ cảnh báo hạn và giá trị hiện hành. Quay về đúng danh sách hoặc lịch | Booking detail và allowedActions. Đồng nhất liên vai |
| H14 | Đón và cung cấp · mã, tình trạng đến, kết quả hạng mục | Xác thực, ghi kết quả, báo hoàn thành / ngoại lệ, minh chứng, tranh chấp | Mã hết hiệu lực, chưa trả đủ, ghi vắng trước hạn, không có quyền hoặc còn điều chỉnh có lý do | Fulfillment view và actions. Chốt từng hạng mục |
| H15 | Yêu cầu và điều chỉnh · ngữ cảnh, lịch cũ/mới và giá/tiền | Trả lời hoặc gửi phương án / từ chối, trao đổi | Dữ liệu đổi báo kiểm giá/lịch lại; nhóm yêu cầu khác Tin nhắn; có quyền thì xử lý hủy | Requests/proposals/adjustments, unread, cancellation |
| H16 | Quản lý · nhóm kinh doanh, hợp tác, hồ sơ, chăm sóc, Voucher, tài khoản | Mở khu cần quản lý / quay lại đúng nhóm | Màn trống có hành động vào đúng nghiệp vụ | Liên kết tới màn chuẩn của từng chức năng |
| H17 | Tiền và kinh doanh · Tổng hợp, Qua Nếp., Trực tiếp, kỳ và thời điểm | Mở bảng kê hoặc sổ phù hợp / đổi kỳ, báo cáo, công nợ | Hiện 0 khi dữ liệu trả 0. Trống, không có quyền, lỗi và chưa có dữ liệu khác nhau | Workspace report, outbound, entries. Không cộng đôi dòng qua Nếp. |
| H18 | Bảng kê, chứng từ, quyền hưởng/công nợ · giá trị, mốc, liên hệ đơn | Xem chứng từ hoặc mở từng đơn / lọc kỳ, xuất | Số dư tại thời điểm và giao dịch trong kỳ có nhãn riêng. Chỉ hiện điều khoản bù trừ theo quyền | Finance outbound, finance statement CSV, debt |
| H19 | Trực tiếp · sổ thu/hoàn, báo cáo và chi phí | Chọn đơn để ghi thu, thỏa thuận hoàn, hoàn hoặc ghi chi / lọc | Xem căn cứ, xác nhận, sửa theo quy trình hiện hành. Không dùng sổ cho tiền giải ngân | Direct entries, workspace expenses/reports |
| H20 | Hồ sơ và quảng bá, bài viết, đánh giá, phản ánh, Voucher, cài đặt | Về đúng chức năng soạn/đọc/phản hồi | Đánh giá và nội dung đang kiểm duyệt có trạng thái; giữ điều kiện voucher | Existing endpoints và quyền. Admin giữ vai kiểm duyệt |

### Tổng quan thích ứng

| Tình trạng | Hiện trước | Hành động | Khi kết thúc |
|---|---|---|---|
| Đang đăng ký | Phần hồ sơ còn thiếu | Tiếp tục hồ sơ | Xem lại và gửi |
| Chờ duyệt | Nếp. đang xem, thời điểm gửi | Xem hồ sơ đã gửi | Cập nhật khi nhận trạng thái |
| Cần bổ sung | Ghi chú và phần yêu cầu | Sửa hồ sơ | Tái gửi theo quyền |
| Duyệt chưa kích hoạt | Bước thỏa thuận/tài khoản/kỳ còn thiếu | Mở Hợp tác tại điều kiện thiếu | Kích hoạt khi hệ thống xác nhận |
| Chưa có dịch vụ | Chọn loại phù hợp | Tạo nội dung đầu tiên | Xem tiến độ của nội dung |
| Chưa mở bán | Lý do theo cấu hình | Đi tới lịch hoặc điều kiện còn thiếu | Lịch hợp lệ mới nhận đặt |
| Đang hoạt động | Việc/đơn chờ hộ, lịch đón/ở/trả, yêu cầu | Mở việc có hạn gần nhất | Trở về Tổng quan giữ ngữ cảnh |
| Sắp hết hạn/hết hạn | Hạn, khả năng nhận mới, việc hợp tác | Mở gia hạn và điều kiện; lịch đã nhận còn xem được | Khi API xác nhận trạng thái, cập nhật quyền |

### Biểu mẫu và cách mở bán theo loại

| Loại | Trường ưu tiên | Nút tiếp theo và điều kiện |
|---|---|---|
| Lưu trú | Ảnh, điểm, mô tả, giá đêm, tối đa khách, giờ nhận/trả | Điều kiện phòng và khoảng lịch hiện hành. Không buộc tạo slot dịch vụ |
| Ẩm thực | Điểm tổ chức, khung ăn, cách lên món, dị ứng, số người, giá | MENU hiện cấu hình món phù hợp. HOST_CHOICE không nhập tùy chọn menu nếu schema không cho |
| Trải nghiệm | Thời lượng, điểm, điều kiện, giới hạn, phương thức | Tạo lịch có sẵn serviceId, điểm và offer. Hệ thống kiểm tra đồ dùng nếu dùng chung |
| Gói kết hợp | Nội dung, điểm, giá gói, điều kiện và thời lượng có sẵn | Không giả định gói là tự động gộp các line. Giá/sức chứa theo offer |
| Đặc sản | Tên, giới thiệu, ảnh, điểm nếu có, liên hệ và cung cấp | Xem tiến độ duyệt/công khai. Không hiện biểu mẫu lịch đặt |
| Dịch vụ khác | Chọn đúng danh mục, nơi nhận, đơn vị tính phù hợp | Câu hỏi theo offer, không gán xe/hướng dẫn khi loại chưa được dữ liệu xác nhận |

[Ảnh](16_VISUAL_INDEX.md) · [Kỹ thuật](14_TECHNICAL_IMPACT_AND_IMPLEMENTATION_PLAN.md)
