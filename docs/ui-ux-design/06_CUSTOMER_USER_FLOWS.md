# Luồng thao tác khách

```mermaid
flowchart TD
 A["Tìm hoặc chọn trong hồ sơ hộ"] --> B["Chi tiết hoặc chọn nhanh"]
 B --> C["Chọn ngày / giờ / khách / món"]
 C --> D{"Thêm được?"}
 D -->|Lỗi hoặc hết chỗ| C
 D -->|Có| E["Đã thêm · giỏ chưa giữ chỗ"]
 E -->|Chọn tiếp| A
 E -->|Xem giỏ| F["Giỏ theo hộ"]
 F --> G["Báo giá, liên hệ, điều kiện và xác nhận"]
 G --> H{"Gửi giữ chỗ theo hộ"}
 H -->|Thành công| I["Mã đơn → Chi tiết"]
 H -->|Hết chỗ, giá đổi| F
 H -->|Mất phản hồi| J["Đối chiếu thao tác đã gửi"]
 J --> I
 J --> F
```

```mermaid
flowchart LR
 A["Chuyến đi / thông báo / Tin nhắn"] --> B["Cùng Chi tiết đơn"]
 B --> C["Đề nghị đổi lịch"]
 C --> D["Chờ hộ → thấy phương án"]
 D --> E["Lịch cũ, lịch mới, số tiền, hạn"]
 E --> F{"Đồng ý trước hạn?"}
 F -->|Đủ điều kiện| G["Cùng mã đơn và cam kết đã cập nhật"]
 F -->|Hết hạn hoặc giá/lịch đổi| B
 B --> K["Xem kết quả → xác nhận / hỗ trợ"]
```

| Luồng | Điểm vào → thao tác chính → kết quả | Cửa quay lại / ngoại lệ |
|---|---|---|
| Phòng | Khám phá/Lưu trú → xem phòng → Chọn ngày ở → số khách → Thêm → Xem giỏ → kiểm điều kiện/gửi → đơn | Khôi phục nguồn và vị trí. Ngày gợi ý có thể sửa. Lỗi sức chứa giữ ô đã nhập |
| Hai phòng và một trải nghiệm | Mở danh sách đã có ngữ cảnh → chọn từng mục → tiếp tục hai lượt → mở giỏ sau mục cuối → kiểm và gửi | Có thể dùng chọn nhanh ở hồ sơ hộ. Điều kiện không bị bỏ. [So sánh thao tác](12_CURRENT_VS_PROPOSED.md) |
| Nhiều hộ | Nhóm theo hộ → kiểm giá từng hộ → gửi nhóm A → kết quả A → gửi B độc lập | B hết chỗ/đổi giá giữ giỏ B. Mở lại chi tiết A bằng mã, không phụ thuộc B |
| Tìm lại đơn | Chuyến đi → nhóm hoặc tìm → chi tiết theo ID và mã | Lối tắt thông báo/Cá nhân mở cùng màn hoặc bộ lọc cũ. Back về đúng nguồn |
| Đổi lịch | Cùng chi tiết → viết đề nghị → chờ → từ Cần xử lý mở đối chiếu → xác nhận | Thời hạn và khoản chênh hiện trước xác nhận. Trường hợp cần thanh toán đi qua bước chính thức |
| Khách đến và hoàn thành | Chi tiết khi đủ quyền → xem mã khách đến → kiểm tiến trình → xem kết quả từng mục → xác nhận | Phục vụ một phần/tranh chấp mở chi tiết. Hộ và khách có mốc xác nhận riêng |
| Hủy/hoàn/chứng từ | Chi tiết → lý do → xem ảnh hưởng và gửi → chờ hộ → xem khoản hoàn nếu có | Sau gửi, phân biệt chờ xác nhận hủy với đã hủy. Chỉ cho rút theo quyền |
| Hỏi, nhắn và phản ánh | Nội dung công khai hoặc đơn → nhắn hoặc mở yêu cầu → trả lời/tra cứu | Hỏi không tạo booking. Đổi lịch, hủy, xác nhận và thanh toán sử dụng thao tác chính thức |
| Đã lưu | Lưu từ thẻ/chi tiết → Đã lưu → mở nội dung hoặc bỏ lưu | Bỏ lưu giữ cuộn. Mục đã ẩn hiện thông tin khả dụng và lối về Khám phá |

[Đặc tả](05_CUSTOMER_SCREEN_SPECIFICATIONS.md) · [Tiêu chí](13_USABILITY_AND_ACCEPTANCE_CRITERIA.md)
