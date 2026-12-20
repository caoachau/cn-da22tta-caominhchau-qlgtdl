# Nếp. · Task 1 Vòng 2

**Mã khảo sát** `a8a869b0159aa1117fe028e0d5742f364680c83a` · **Mốc tài chính** `e5cd9da5ebba35d72c641fa1e7e6a7303c3e47d2`. Nền khách, hộ và Admin dựa trên bộ thiết kế V1 đã được duyệt. Vòng này tiếp tục ở phạm vi thiết kế. Prototype HTML dùng dữ liệu trình bày cục bộ.

[Mở prototype](prototype/index.html) · [Danh mục thay đổi và hình trước–sau](02_VAN_DE_VA_ANH_DOI_CHIEU.md) · [Biểu mẫu](03_DOI_CHIEU_TRUONG_BIEU_MAU.md) · [Ma trận vai và trạng thái](04_MA_TRAN_TRANG_THAI_LIEN_VAI.md) · [Kiểm tra](05_KIEM_TRA_HANH_TRINH.md) · [Quyết định kỹ thuật](06_QUYET_DINH_KY_THUAT.md)

Giải nén toàn bộ ZIP, mở `prototype/index.html` trong Chrome hoặc Edge. Chọn màn hình trong thanh của bản thử. Bật **Xem wireframe** khi cần xem bố cục. Mở phần **Tình huống dùng để duyệt thiết kế** trên chi tiết để đổi trạng thái. Giỏ cho mô phỏng đổi giá và mất phản hồi sau khi đã thêm hạng mục. Đơn mẫu tạo trong prototype dùng mã `MẪU-xx`. Các bản ghi có mã DC dùng để đối chiếu cách truyền ID, với thông tin hoặc trạng thái mẫu có nhãn.

### Quyết định tiếp tục áp dụng

Giữ 5 tab khách và 5 tab hộ. Khách dùng một Chuyến đi, thêm giỏ xong chọn tiếp. Tổng quan hộ thích ứng. Lịch có hai chế độ. Dịch vụ có form theo loại và chỉ dẫn mở bán. Hộ dùng một trung tâm tài chính với ba chế độ. Nhận diện Nếp. và Admin từ bản chốt là nền đối chiếu. V2 tổ chức lại các màn cần rõ hơn trong phạm vi đó.

### Căn cứ dữ liệu và hình

- Dữ liệu cấu trúc dựa trên `docs/ui-ux-review`, bộ nghiệm thu và mã Flutter/Backend của commit trên. Tên và quan hệ hộ, điểm, phòng/dịch vụ lấy từ seed demo đã có, ví dụ Cồn Chim có Nhà vườn ven mương và Hiên bếp theo mùa. Hạng mục phòng thứ hai phục vụ ca giỏ hỗn hợp mô phỏng theo kịch bản baseline, không phải bổ sung dữ liệu demo.
- Các ảnh đến từ tài nguyên trong repo. Tiền mẫu, lịch tháng, trạng thái nhiều trục, ảnh vùng và dữ liệu phục vụ là minh họa thiết kế. Bộ ảnh “Trước” lấy từ **prototype V1**, không phải ảnh runtime. Bộ ảnh khảo sát runtime ở báo cáo trước.
- Thử điều hướng và trạng thái cục bộ bằng trình duyệt. Chi tiết các giới hạn kiểm tra, phạm vi lặp lại và số thao tác nằm trong [kết quả kiểm tra](05_KIEM_TRA_HANH_TRINH.md).
