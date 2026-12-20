# Trường nội dung có thể quản lý

| Trường hoặc nội dung | Hộ | Điểm | Phòng | Dịch vụ | Đặc sản |
|---|---|---|---|---|---|
| Tên và mô tả đầy đủ | title/body | title/body | title/body | title/body | title/body |
| Mô tả ngắn tách riêng | Chưa có trường chung ở profile | Chưa có | Chưa có | Chưa có | Chưa có |
| Địa chỉ và địa phương | Hồ sơ hộ, dùng cho giới thiệu/liên hệ | Địa chỉ điểm đón thực tế | Lấy theo placeId | Điểm mặc định hoặc điểm của slot | Hồ sơ liên hệ hộ, không có điểm giao sản phẩm |
| Tọa độ | mapUrl tùy chọn; hồ sơ không có cặp tọa độ riêng | Hỗ trợ coordinates tùy chọn; UI nhập link bản đồ, giữ tọa độ có sẵn | Theo điểm | Theo điểm hiệu lực | Chưa có tọa độ sản phẩm |
| Giá và đơn vị | Không bán ở cấp hộ | Không phải hạng mục tính giá | Giá phòng/đêm | Từ offer; giá theo slot có thể ghi đè | Giá và đơn vị tham khảo |
| Thời gian | Không có khung giờ ở cấp hồ sơ | Lịch truy theo hoạt động tại điểm | Giờ nhận/trả và khoảng đêm | Thời lượng mặc định; thời gian thực của slot | Không có lịch nhận hàng |
| Sức chứa | Không có chỉ tiêu duy nhất ở hồ sơ | Không có quota chung theo điểm | Số khách tối đa/phòng | Người/slot, giới hạn offer và quota đồ dùng | Không có tồn kho bán |
| Tiện nghi / nội quy | Giới thiệu theo sections | Mô tả/đường đi | amenities, houseRules | participationConditions, preparationNotes | Mô tả giới thiệu |
| Giá bao gồm / không gồm | Chưa có trường nghiệp vụ ở cấp hộ | Mô tả điểm | terms | terms của offer | Chưa có điều khoản mua trực tuyến |
| Thực đơn | Thuộc dịch vụ của hộ | Không có thực đơn theo điểm | Có thể ghi bữa ăn trong điều kiện | MENU/HOST_CHOICE, món trong addons | Không dùng mô hình menu booking |
| Liên hệ và điểm hẹn | Điện thoại/Zalo hồ sơ, có phạm vi công bố | Điện thoại, hướng dẫn, mapUrl của điểm | Theo snapshot điểm | Theo snapshot điểm của slot/offer | Xem hộ và nhắn tin |
| Ảnh | Avatar riêng, bìa/album theo phiên bản | Bìa/album | Bìa/album | Bìa/album | Bìa/album |

Nội dung thẻ cắt từ mô tả nếu cần hiển thị ngắn. Ảnh phụ, tài liệu giới thiệu công khai và ảnh nhận diện hộ là dữ liệu khác nhau. Kế hoạch kinh doanh, giá hiện hành, phần lịch và kết quả phục vụ có phạm vi quyền riêng. Gói cố định dùng nội dung service/offer, chưa có danh sách thành phần có thể đặt từng mục. Bài viết có loại nội dung và quy trình duyệt. Banner lưu ảnh dạng URL và điều hướng danh mục.

Nguồn đối chiếu bao gồm schemas.js của households, rooms, services, catalog, các router nội dung, Flutter definitions.dart, reference_widgets.dart, detail_booking_pages.dart và form quản trị. Xem từ điển phần đầu vào bắt buộc và tùy chọn.