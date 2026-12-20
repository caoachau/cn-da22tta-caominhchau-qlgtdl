# Phòng lưu trú dự kiến

| Mã | Hộ | Điểm | Tên | Giá VND/đêm | Số khách tối đa | Nhận/trả | Điều kiện |
| --- | --- | --- | --- | --- | --- | --- | --- |
| H01-R01 | H01 | H01-P01 | Phòng cửa vườn (mô phỏng) | 375000 | 2 | 14:00/12:00 | Nhận theo giờ, số người bằng hoặc dưới sức chứa; báo trước khi đến muộn. |
| H01-R02 | H01 | H01-P01 | Phòng hiên rạch (mô phỏng) | 405000 | 2 | 15:00/11:00 | Nhận theo giờ, số người bằng hoặc dưới sức chứa; báo trước khi đến muộn. |
| H01-R03 | H01 | H01-P01 | Phòng gác gỗ (mô phỏng) | 330000 | 2 | 14:00/12:00 | Nhận theo giờ, số người bằng hoặc dưới sức chứa; báo trước khi đến muộn. |
| H01-R04 | H01 | H01-P01 | Phòng gia đình tre (mô phỏng) | 590000 | 4 | 15:00/11:00 | Nhận theo giờ, số người bằng hoặc dưới sức chứa; báo trước khi đến muộn. |
| H01-R05 | H01 | H01-P01 | Phòng đôi sân sau (mô phỏng) | 355000 | 2 | 14:00/12:00 | Nhận theo giờ, số người bằng hoặc dưới sức chứa; báo trước khi đến muộn. |
| H03-R01 | H03 | H03-P01 | Phòng nhìn tán cây (mô phỏng) | 395000 | 2 | 14:00/12:00 | Nhận theo giờ, số người bằng hoặc dưới sức chứa; báo trước khi đến muộn. |
| H03-R02 | H03 | H03-P01 | Phòng đôi hiên thấp (mô phỏng) | 425000 | 2 | 15:00/11:00 | Nhận theo giờ, số người bằng hoặc dưới sức chứa; báo trước khi đến muộn. |
| H05-R01 | H05 | H05-P01 | Phòng hiên Nam (mô phỏng) | 415000 | 2 | 14:00/12:00 | Nhận theo giờ, số người bằng hoặc dưới sức chứa; báo trước khi đến muộn. |
| H05-R02 | H05 | H05-P01 | Phòng đôi trước vườn (mô phỏng) | 445000 | 2 | 15:00/11:00 | Nhận theo giờ, số người bằng hoặc dưới sức chứa; báo trước khi đến muộn. |
| H05-R03 | H05 | H05-P01 | Phòng gia đình Bếp Ấm (mô phỏng) | 370000 | 2 | 14:00/12:00 | Nhận theo giờ, số người bằng hoặc dưới sức chứa; báo trước khi đến muộn. |
| H05-R04 | H05 | H05-P01 | Phòng gác sáng (mô phỏng) | 630000 | 4 | 15:00/11:00 | Nhận theo giờ, số người bằng hoặc dưới sức chứa; báo trước khi đến muộn. |
| H06-R01 | H06 | H06-P01 | Phòng đôi rèm vải (mô phỏng) | 425000 | 2 | 14:00/12:00 | Nhận theo giờ, số người bằng hoặc dưới sức chứa; báo trước khi đến muộn. |
| H06-R02 | H06 | H06-P01 | Phòng gia đình hiên thấp (mô phỏng) | 455000 | 2 | 15:00/11:00 | Nhận theo giờ, số người bằng hoặc dưới sức chứa; báo trước khi đến muộn. |
| H06-R03 | H06 | H06-P01 | Phòng nghỉ sân trong (mô phỏng) | 380000 | 2 | 14:00/12:00 | Nhận theo giờ, số người bằng hoặc dưới sức chứa; báo trước khi đến muộn. |
| H08-R01 | H08 | H08-P01 | Phòng tre mái thấp (mô phỏng) | 445000 | 2 | 14:00/12:00 | Nhận theo giờ, số người bằng hoặc dưới sức chứa; báo trước khi đến muộn. |
| H08-R02 | H08 | H08-P01 | Phòng hai giường (mô phỏng) | 475000 | 2 | 15:00/11:00 | Nhận theo giờ, số người bằng hoặc dưới sức chứa; báo trước khi đến muộn. |

Chi tiết nội quy và tiện nghi lưu theo room profile. Giá phòng mô phỏng dùng đơn vị đêm và lấy từ nightlyPriceVnd; check-in/out chuyển theo giờ điểm. H01 và H05 có nhiều phòng cùng điểm để diễn chọn một hoặc nhiều phòng. Room của H06/H08 có nhánh tạm ngưng dùng lịch chặn. Chỉ tạo booking khi API khả dụng và chủ thể đúng hộ. Phòng dùng exclusive theo lịch, không tạo slot dịch vụ để thay phòng.

[CSV phòng](data/rooms.csv) · [JSON phòng](data/rooms.json).
