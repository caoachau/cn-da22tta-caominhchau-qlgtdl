# Hạn chế còn lại

F3.1 giữ giới hạn ảnh H01/H05, thiết bị thật và tài chính ngoài Mock. Phần kiểm UI bổ sung ghi rõ bước đã thao tác cùng trạng thái. BN04 đã kiểm URL và trạng thái theo lịch, còn kiểm hiển thị thực tế sau 07:00 ngày 19/12/2026. [Bảng liên vai](06_CROSS_ROLE_E2E_RESULTS.md) · [Đối chứng BN04](evidence/f31/demo-ui.json)

- Còn 279 vị trí ảnh thiếu, ưu tiên bộ ảnh H01/H05 và BN02/03/05. BN04 bắt đầu ngày 19/12. Hai ảnh bài viết mới dành cho biên tập vì hợp đồng bài viết chưa nhận ảnh. [Hình ảnh](02_MEDIA_AND_DATA_RESULTS.md)
- Một số trạng thái đơn lịch sử chỉ tồn tại trong nhánh Mock. Tái hiện dùng lại script nhánh, lấy đúng ID của lượt chạy. Schema chuẩn còn đủ 37 đơn để trình diễn các trạng thái đã có.
- Trang Giải ngân của Admin hiển thị và xử lý lệnh đã lập. Trong F3.1, khâu tạo lệnh đủ điều kiện dùng API vì thiếu đường vào danh sách khoản phải trả hộ trên web. [Phát hiện F3.1-P02-01](09_BUG_REGISTER.md)
- Chưa kiểm đầy đủ từng chuỗi liên vai trên UI, bàn phím trên điện thoại thật, Android/iPad thật, mạng di động hoặc đính kèm ảnh trong các điều kiện đó. Các nhánh tài chính có minh chứng HTTP riêng.
- Chỉ đường thực địa phụ thuộc tọa độ đã xác minh. Số liệu giá, thời gian, tài khoản và địa điểm hẹn trong bộ demo là mô phỏng.
- OTP, khôi phục mật khẩu qua email, đăng nhập bên thứ ba, bán hàng và giao hàng tiếp tục theo phạm vi đã chốt. SePay trực tiếp và tiền thật chưa có nghiệm thu. [Hạn chế tài chính](../docs/finance-review/FINANCE_PRODUCTION_GAPS.md)
