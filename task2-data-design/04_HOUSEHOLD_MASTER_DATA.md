# Hồ sơ hộ và phân bổ thực thể

| Mã | Tên mô phỏng | Vùng | Mô hình | Duyệt hồ sơ | Hợp tác/kịch bản | Điểm | Phòng | Ăn | TN | Gói | Bổ trợ | SP | Bài | Đồ dùng | Slot | Đơn |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| H01 | Nhà Bờ Rạch (mô phỏng) | Z01 | Homestay nhiều phòng, vườn và bữa sáng | APPROVED | ACTIVE | 2 | 5 | 2 | 3 | 1 | 1 | 2 | 2 | 2 | 28 | 10 |
| H02 | Bếp Lá Non (mô phỏng) | Z05 | Bếp ẩm thực chuyên menu và hộ lên món | APPROVED | ACTIVE | 1 | 0 | 4 | 1 | 1 | 0 | 3 | 2 | 1 | 24 | 7 |
| H03 | Vườn Gió Cù Lao (mô phỏng) | Z02 | Nhà vườn, nghỉ ít phòng, hoạt động theo mùa | APPROVED | ACTIVE | 2 | 2 | 1 | 4 | 1 | 1 | 2 | 2 | 2 | 28 | 7 |
| H04 | Xưởng Sợi Mộc (mô phỏng) | Z06 | Nghề truyền thống và đặc sản thủ công | APPROVED | ACTIVE | 1 | 0 | 1 | 3 | 1 | 1 | 3 | 2 | 2 | 24 | 5 |
| H05 | Sân Lúa Bếp Ấm (mô phỏng) | Z01 | Đa dịch vụ nhiều điểm, giỏ hỗn hợp ưu tiên | APPROVED | ACTIVE | 2 | 4 | 2 | 3 | 2 | 1 | 2 | 1 | 2 | 32 | 10 |
| H06 | Hiên Muối Gió (mô phỏng) | Z04 | Lưu trú ven biển, có lịch chặn theo vận hành | APPROVED | ACTIVE | 2 | 3 | 2 | 2 | 1 | 1 | 1 | 2 | 1 | 24 | 5 |
| H07 | Bếp Giồng Đất (mô phỏng) | Z03 | Ẩm thực, bối cảnh văn hóa, nội dung có nguồn | APPROVED | ACTIVE | 1 | 0 | 3 | 2 | 1 | 0 | 2 | 2 | 2 | 24 | 6 |
| H08 | Nhà Hai Bến (mô phỏng) | Z07 | Hộ nhiều điểm, một nơi lưu trú và một nơi phục vụ | APPROVED | ACTIVE | 2 | 2 | 1 | 3 | 2 | 1 | 2 | 1 | 1 | 28 | 8 |
| H09 | Gian Trà Cây Bàng (mô phỏng) | Z08 | Hộ gần ngày gia hạn | APPROVED | EXPIRING | 1 | 0 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 12 | 1 |
| H10 | Vườn Lá Soi (mô phỏng) | Z02 | Hộ hết hạn hợp tác xem đơn cũ | APPROVED | EXPIRED | 1 | 0 | 0 | 1 | 1 | 0 | 1 | 0 | 1 | 8 | 1 |
| H11 | Hộ Tập Sự Lá Sáng (mô phỏng) | Z03 | Hộ mới đang chờ duyệt hồ sơ | PENDING | APPLICATION_PENDING | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| H12 | Bếp Sân Đón (mô phỏng) | Z05 | Hộ đã duyệt, chưa mở bán | APPROVED | NOT_ON_SALE | 2 | 0 | 1 | 1 | 0 | 0 | 1 | 1 | 1 | 8 | 0 |

Đăng ký tác nhân dưới vai khách thành viên. Nộp tên, mô tả, địa chỉ/địa phương, liên hệ thử do harness cung cấp và điểm đầu tiên. Admin phê duyệt mới gán quyền HOUSEHOLD. H11 đứng trước bước duyệt để diễn, điểm P01 của hộ chờ bước duyệt tạo/công bố theo luồng tích hợp. H12 hồ sơ có thể duyệt nhưng lịch và nội dung giữ trạng thái riêng. H09 tạo kỳ phí sao cho còn 6 ngày tại D và H10 có kỳ đã hết trước D. H11 và H12 trong cột kịch bản là checkpoint hồ sơ/lịch, không phải enum hợp tác. Đọc acceptsBookings và paidThrough để xác minh, không gán trạng thái qua SQL. H10 vẫn đọc đơn cũ do setup ở lúc còn đủ điều kiện.

Bảng dưới dùng mã hộ để phân bổ nội dung, không phải tên cá nhân. Tài khoản dùng tên miền .invalid. Mật khẩu và liên hệ hợp lệ cho khâu test sinh nội bộ, không nằm trong gói.

[Chi tiết hồ sơ](data/households.json) · [Phân bổ CSV](data/household-allocation.csv) · [Tài khoản kịch bản](data/accounts.csv).
