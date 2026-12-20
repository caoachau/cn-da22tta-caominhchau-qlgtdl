# F2 · Hiệu năng trên dữ liệu Task 2

Node 22, MySQL 8.4.11 trên Docker loopback, API cổng 5098. Mỗi API lấy một mẫu đầu và ba mẫu ấm tuần tự. Tiến trình đã chạy trước mẫu đầu. [Dữ liệu đo](evidence/api-and-performance.json)

| Thao tác | Mẫu đầu (ms) | Trung vị ấm (ms) |
|---|---:|---:|
| Banner | 6 | 5 |
| Danh sách 12 dịch vụ | 37 | 27 |
| Tìm tên tiếng Việt | 30 | 20 |
| Hồ sơ H05 | 28 | 29 |
| Báo giá phòng | 55 | 36 |
| Lịch H05 | 111 | 94 |
| Chi tiết BKD010 | 81 | 80 |
| Giao dịch thu Mock | 25 | 23 |

Chrome ghi thời gian từ điều hướng tới CTA BN01 lần lượt 17.089 ms ở 360 px, 15.330 ms ở 390 px và 13.539 ms ở 430 px. Flutter chạy debug và cùng máy với hồi quy. Khi bấm CTA, API nhóm nội dung được gọi thêm một lần với query của màn đích. Có hai đường dẫn ảnh điểm xuất hiện hai lần trong lát cắt mở trang và bấm CTA. Mẫu này chưa tách riêng các query nên chưa kết luận call trùng. Số đo chưa đại diện hiệu năng Android/iPad, mạng di động hoặc tải lớn. [Kết quả từng màn](evidence/runtime-ui.json) · [Dung lượng từng ảnh](evidence/f1-results.json)
