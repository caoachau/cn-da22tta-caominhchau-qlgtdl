# Danh sách quyết định trước khi triển khai

| Mã | Quyết định cần phê duyệt | Phương án thiết kế | Tác động |
|---|---|---|---|
| DES-01 | Khu vực và phạm vi địa danh | Dùng Trà Vinh cũ cho tên du lịch, Vĩnh Long và tên cấp xã hiện hành cho địa chỉ; đủ 8 chủ đề | Cần rà địa chỉ, lối vào thực tế và tránh nhầm hộ thật |
| DES-02 | Mức áp taxonomy | Dùng danh mục code N2_… hiện có API. Thử phân loại đủ 7 service trong schema thử; giữ whitelist tối thiểu làm đề xuất sau | Flutter khách/hộ, kiểm duyệt Admin, không đổi enum/schema |
| DES-03 | Gói và bổ trợ | Gói một suất, 6 dịch vụ tại điểm. Menu là addon. Giữ xe/dụng cụ thuộc tài nguyên | Không thêm hợp đồng đặt giữ cấu phần, thương mại điện tử hoặc thuê riêng |
| DES-04 | Hạn và quy mô demo | 12 hộ, 60 dịch vụ, 240 slot, 60 đơn thiết kế; dựng checkpoint theo từng nhánh | Chốt nhóm nào cần có đồng thời tại buổi diễn, nhóm phụ thuộc clock |
| DES-05 | Quyền ảnh và bối cảnh | Tự chụp/đặt chụp trước; Commons từng tệp nếu đủ quyền. Không dùng ảnh không đúng vùng; AI chỉ minh họa nếu được duyệt | 285 đầu mục ảnh đang ở danh sách việc cần chuẩn bị |
| DES-06 | Banner và bài viết | Banner gói dẫn services; bài viết đi theo 4 contentKind, lưu shot bài ở gói biên tập | Chưa yêu cầu thêm target hoặc endpoint ảnh |
| DES-07 | Vai dữ liệu và bảo mật | Tên miền .invalid, contact fixture và khoản Mock. Không đưa địa chỉ/tài khoản cá nhân thật, hạn chế xuất admin logs | Chủ dự án duyệt ai có quyền cung cấp ảnh, thông tin khách và truy cập ZIP |
| DES-08 | Kịch bản hộ mới xuyên suốt | Ca chính minh họa H11 chờ duyệt và H12 mở bán; nếu cần cùng một hộ end-to-end, clone nhánh và bổ sung mẫu H11 | Clone tách thống kê, giữ mốc chuẩn |
| DES-09 | Tiền qua Nếp. và giao dịch thử | Chỉ dùng policy đã nghiệm thu và driver Mock. Các trạng thái chờ hoàn/giải ngân theo API | Không thay biểu phí, Voucher, BALANCE_EXPIRED, quyền nhận hoặc Ledger |
| DES-10 | Tái tạo và khôi phục | Run marker + checkpoint, dựng schema thử mới theo D; backup DB/media đồng bộ trong test nếu cần | Được thực thi sau xác nhận phạm vi |

**Giới hạn của gói thiết kế**. Chưa có ảnh nào được thu thập hoặc cấp quyền trong đợt này. Thông tin vùng có nguồn, địa chỉ cụ thể của hộ và điểm mới vẫn chưa xác minh. CSV/JSON chứa dữ liệu dự kiến. Kiểm tra schema offline không tương đương nạp dữ liệu thành công.
