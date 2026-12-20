# Luồng thao tác hộ

```mermaid
flowchart TD
 A["Tài khoản → Hồ sơ hộ và điểm"] --> B["Nhập, ảnh, xem lại → gửi"]
 B --> C{"Kết quả xét duyệt"}
 C -->|Cần bổ sung| B
 C -->|Đã duyệt| D["Hợp tác: thỏa thuận, tài khoản, kỳ phí"]
 D --> E["Dịch vụ đầu tiên → form theo loại"]
 E --> F["Xem lại → gửi nội dung"]
 F --> G["Tiến độ điều kiện mở bán"]
 G --> H["Tạo lịch từ đúng dịch vụ và điểm"]
 H --> I["Xem lại → mở nhận hoặc lưu nháp"]
 I --> G
```

```mermaid
flowchart TD
 A["Tổng quan / Đơn đặt / Lịch / Thông báo / Tin nhắn"] --> B["Chi tiết đơn hộ"]
 B --> C{"Có hành động của hộ?"}
 C -->|Cần trả lời| D["Xác nhận / từ chối / xem yêu cầu"]
 C -->|Đến giờ| E["Kiểm mã khách / ngoại lệ"]
 E --> F["Ghi từng hạng mục"]
 F --> G["Báo hoàn thành / chờ xác nhận"]
 C -->|Chờ người khác| H["Xem hạn và người xử lý"]
 G --> I["Chứng từ, quyền hưởng, giải ngân theo nguồn"]
```

| Luồng | Bước chính | Bước tiếp nếu bị ngắt |
|---|---|---|
| Đăng ký | Tài khoản → mở hồ sơ → hồ sơ/điểm/ảnh → xem lại → gửi | Giữ dữ liệu chưa mất, tập trung phần yêu cầu bổ sung và xem bản gửi |
| Hợp tác | Điều kiện hợp tác → thỏa thuận → tài khoản → kỳ, phí → theo dõi kích hoạt | Hộ xem phần còn thiếu và ai xác minh. Thao tác Mock trong hệ thống kiểm thử hiện có |
| Mở bán | Dịch vụ → mẫu theo loại → xem lại → gửi → tiến độ → mở lịch từ chi tiết → xem lại → mở | Từ thông báo kết quả mở trực tiếp tiến độ. Không hỏi lại loại, điểm đã biết. Phòng và đặc sản theo quy tắc riêng |
| Thiết lập lịch | Lịch mở bán/Chi tiết dịch vụ → tạo khung → ngày/giờ/sức chứa/offer → xem lại → xác nhận | Lỗi cạnh tranh cho làm mới điều kiện, giữ lựa chọn và nhu cầu khung |
| Xác nhận đơn | Mở thẻ việc hoặc đơn → xác nhận nhận khách → đọc và xác nhận | Từ chối có lý do khi được phép. Nếu xung đột, tải chi tiết và hiện việc còn lại |
| Đón và phục vụ | Lịch phục vụ/đơn → xác thực → ghi kết quả từng hạng mục → báo hoàn thành | Đến trễ/vắng/chưa trả đủ hoặc cần hỗ trợ đi theo hành động chính thức. Giữ mô tả phần đã phục vụ |
| Xem khoản được nhận | Tổng quan mở nhanh hoặc Quản lý → Tiền và kinh doanh → đúng mode hoặc chứng từ | Mốc báo cáo và nguồn tiền lưu riêng, mở đúng đơn, không tạo tổng lẫn nguồn |

## Phân nhóm đơn và lịch

1. **Cần xác nhận** gồm yêu cầu mới còn hạn và đang đợi hành động nhận/từ chối của hộ. Không gồm đơn đang chờ khách trả trước.
2. **Cần xử lý** gồm tác vụ chủ động của hộ như hủy, phương án, bất thường hoặc tranh chấp cần phản hồi. Cảnh báo ưu tiên hạn gần nhất. Nếu mục chỉ chờ khách/Admin, dùng nội dung theo dõi.
3. **Đang phục vụ** gồm ca đã tới thời điểm/phục vụ hoặc kết quả còn mở theo quy tắc API. **Sắp phục vụ** gồm cam kết tương lai. Không suy ra hộ cần tự xác thực trước cửa sổ cho phép.
4. **Lịch sử** gồm trạng thái kết thúc. Nghĩa vụ chưa xử lý hiện dưới Cần xử lý hoặc badge ở lịch sử theo quyền, có liên kết tới đúng đơn. Chọn nhóm chính theo thứ tự Cần xác nhận hợp lệ → việc hộ phải xử lý → Đang phục vụ → Sắp phục vụ → Lịch sử. Đơn đang chờ khách trước khi cam kết có phạm vi theo dõi riêng trong bộ lọc tất cả.
5. **Lịch phục vụ** dùng cam kết và việc. **Lịch mở bán** dùng quy tắc giờ, sức chứa, phòng/đồ dùng/tạm ngưng. Điểm, ngày, loại sự kiện và nguồn hiển thị trên thẻ. Trên tháng dùng tổng theo ngày và mở danh sách ngày, không nhét chi tiết vào ô nhỏ.
