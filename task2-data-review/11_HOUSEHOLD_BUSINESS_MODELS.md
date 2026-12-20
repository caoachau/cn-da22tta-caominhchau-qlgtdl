# Mô hình hộ trong phạm vi dữ liệu hiện có

| Mô hình | Có thể dùng và dữ liệu bắt buộc | Quan hệ cần có | Giới hạn và kịch bản trên UI |
|---|---|---|---|
| Homestay | Hồ sơ đã duyệt, điểm, phòng có giờ nhận/trả, số khách và giá đêm | Hộ → điểm → phòng → item ROOM | Từng phòng là đơn vị đặt. Khách xem tiện nghi, chọn hai đêm, hộ xem lịch nhận/trả và quy tắc chặn |
| Hộ ẩm thực | Điểm, service có offer MENU hoặc HOST_CHOICE, giá/giới hạn và giờ | Hộ → điểm → service → offer/menu → slot | Menu từng offer, không có kho nguyên liệu. Demo so sánh khách chọn món và hộ lên món |
| Hộ nhà vườn | Điểm đón, mô tả, điều kiện, offer theo người và lịch | Service có điểm mặc định, slot xác định điểm thực tế | Cần taxonomy đúng để xuất hiện ở Trải nghiệm. Demo chuyến vườn, giới hạn số người |
| Hộ làm nghề truyền thống | Hồ sơ, điểm, bài viết hoặc service trải nghiệm, giá và thời lượng | Article thuộc hộ; service/offer/slot khi bán | Bài viết và suất trải nghiệm tách nhau. Demo đọc câu chuyện, chọn suất và đồ dùng |
| Hộ giới thiệu đặc sản | Tiêu đề/mô tả, ảnh, giá/đơn vị tham khảo | Hộ → sản phẩm được duyệt → hỏi/nhắn tin | Giới thiệu và liên hệ, chưa mua hàng. Demo khách xem và nhắn tin |
| Hộ đa dịch vụ | Phòng, dịch vụ ăn và trải nghiệm, điểm, lịch, điều kiện | Một hộ, nhiều điểm/loại; booking item chịu lịch riêng | Giỏ hỗn hợp chung một hộ. Demo hai phòng + một hoạt động; gói giá cố định dùng mẫu khác |
| Hộ nhiều điểm | Hai địa chỉ/điểm có nhãn, ảnh và liên hệ riêng | Room.place_id, Service.default_place_id, ServiceSlot.place_id, snapshot item | Demo khác điểm nhận phòng và thực tế trải nghiệm; cần dữ liệu chỉ đường |
| Hộ mới | Tài khoản, hồ sơ/điểm đầu tiên và quyết định Admin | Hộ có DRAFT/PENDING/APPROVED, hợp tác và lịch tách riêng | Có thể hiển thị Tổng quan mới/việc cần làm; demo đọc trạng thái chờ duyệt hoặc chưa có lịch |
| Hộ theo mùa | Dải ngày các slot, lịch chặn phòng/đồ dùng, ghi chú | Điểm → hoạt động → slot; block áp theo room/resource | Có thể mở theo từng suất và chặn theo kỳ. Chưa thấy bảng mùa hoặc bộ lịch lặp riêng trong schema |
| Hộ nhận trực tiếp và qua Nếp. | Hợp tác Mock, khách, lịch, đơn online và đơn ghi trực tiếp | bookings.source, Ledger/receipt cho nền tảng, financial_entries cho trực tiếp | Demo đọc hai nguồn riêng. Bàn giao tài chính đang ở Mock. Tài khoản/ngân hàng trong demo là tổng hợp |

Các kịch bản trên mô tả năng lực có thể dùng lại. Chúng chưa được tạo thêm trong đợt khảo sát. Mô hình có thể chia sẻ một hộ hoặc một điểm trong bộ demo sau khi chủ dự án chọn phạm vi.