# Quyết định mở trước khi triển khai

| ID | Quyết định cần chốt | Mặc định dùng trong thiết kế, giới hạn và ảnh hưởng |
|---|---|---|
| D01 | Tìm toàn bộ Chuyến đi theo tên hộ và dịch vụ | Thiết kế có ô tìm; dùng mã và bộ lọc hiện hành trước. Nếu yêu cầu tên xuyên phân trang, duyệt phạm vi sửa query snapshot và dữ liệu tìm, permission và hiệu năng |
| D02 | Lọc đơn hộ theo điểm/dịch vụ trên toàn bộ phân trang | Dùng agenda/tập đã tải có nhãn phạm vi nếu chưa có API. Duyệt hỗ trợ query và lựa chọn khi một đơn nhiều điểm |
| D03 | Taxonomy Thuê xe/Hướng dẫn/Gói và kết quả bản đồ | Chỉ đưa nội dung khi có code phù hợp. Không dùng tên banner suy luận loại. Dữ liệu Task 2 và mapping danh mục cần quyết định riêng |
| D04 | Lưu nháp chưa gửi qua lần mở lại hoặc nhiều thiết bị | Cho giữ phiên và bản nháp/revision đã lưu hợp lệ. Duyệt lưu bền dữ liệu form trước tạo nếu cần, xem lại phân quyền và rò dữ liệu qua phiên |
| D05 | Dùng ảnh bàn giao dưới dạng nguyên mẫu | Giữ ảnh có sẵn trong dự án và tên demo trong prototype. Nội dung/ảnh thật, khu vực và độ phủ dùng sau khi có phạm vi dữ liệu |
| D06 | Mức ưu tiên và tín hiệu sắp đến | Hiện đơn có deadline/API event, dùng cùng một xếp hạng theo vai. Cần chủ dự án chọn ngưỡng trình bày “sắp tới” theo loại và nhu cầu hộ. Các ngưỡng được hiển thị không sửa thời hạn nghiệp vụ |
| D07 | Thiết kế nào triển khai trước và đo với ai | Đề xuất thử theo hai hành trình ưu tiên là giỏ hỗn hợp và mở bán. Ngưỡng nghiệm thu sử dụng thực tế chốt với đối tượng thử |
| D08 | Hiện lý do chưa mở bán ở một nơi | Ghép tín hiệu rõ từ DTO hiện tại. Nếu trạng thái khác nhau hoặc cần giải thích một cách chuẩn, duyệt dự án xem xét projection chỉ đọc phục vụ UI. Quyền ghi hiện có |
| D09 | Mô hình đích đi từ yêu cầu/thông báo | Khuyến nghị giữ một đối tượng chi tiết và quay về nguồn. Kiểm phạm vi dữ liệu riêng tư khi mở trên cùng app có chuyển vai |

Mười lựa chọn đã phê duyệt nằm ở [tổng quan](01_DESIGN_OVERVIEW.md). Phạm vi nghiệp vụ tài chính, Voucher, BALANCE_EXPIRED, xác thực nâng cao và thương mại điện tử thuộc các quyết định ngoài Task 1.
