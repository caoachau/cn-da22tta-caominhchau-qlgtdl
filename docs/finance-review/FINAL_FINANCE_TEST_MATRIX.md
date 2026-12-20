# Ma trận kiểm thử cuối Giai đoạn 07

Môi trường thử ngày 14/12/2026. MySQL 8.4.11 trong Docker localhost, migration 016, Flutter 3.47.7, Dart 3.13.5 và Chrome. Các bộ con của MySQL chỉ dùng để kiểm lại, không cộng thêm vào số ca hồi quy.

| Phạm vi | Lệnh hoặc minh chứng | Kết quả |
|---|---|---|
| Unit backend | `npm.cmd test --workspace backend` | PASS 137/137, gồm mẫu lợi nhuận liệu chuẩn và ranh giới ngày UTC+7. |
| MySQL hồi quy | `npm.cmd run test:integration` | PASS 244/244. [TAP MySQL 016](evidence/stage07/mysql-regression-016.tap) |
| Migration sạch, chạy lại và nâng cấp | Trong cùng bộ MySQL, gồm ca 227–229 | Kiểm manifest, không thêm seed, chạy lại giữ nguyên và kiểm dữ liệu lịch sử. |
| Cổng tài chính Phase 07 | `node --test --test-name-pattern="adjustment preserves\|outbound Mock\|Phase 07" backend/test/integration/bookings.test.js` với `NODE_ENV=test` | PASS 4/4. [Log kiểm riêng](evidence/stage07/mysql-finance-gates.tap) |
| Flutter Analyze | `dart analyze` trên các tệp Flutter thay đổi | Xem [tóm tắt lệnh](evidence/stage07/test-summary.txt). |
| Flutter Test | `flutter test --no-pub` tại `frontend/mobile-app/tourism_ui` | PASS 99/99. |
| React Test | `npm.cmd test --workspace frontend/admin-web` | PASS 10/10. |
| React Build | `npm.cmd run build --workspace frontend/admin-web` | PASS. |
| Flutter Web | `scripts/build-mobile-web.ps1` với API thử | PASS app khách và hộ. |
| HTTP và Swagger | Schema đường dẫn trong Node và `/api/openapi.json` | Xem [API](04_API_INVENTORY.md). |
| Chrome ba vai | Gửi tài khoản hoàn từ Flutter khách, Admin xác minh và chi Mock, Flutter khách nhận thay đổi, hộ đọc khoản giải ngân, Admin và khách tải CSV | PASS cho giao dịch đối chiếu. [Log và ảnh](evidence/stage07). |
| APK Android | `flutter build apk --debug --no-pub` | PASS hai bản debug từ bản sao thư mục cùng ổ với Pub Cache. [Kết quả kỹ thuật](evidence/stage07/test-summary.txt) |
| Thiết bị hoặc giả lập | `adb devices -l` | NOT RUN, danh sách thiết bị trống khi kiểm. |
| iOS | Không có môi trường Xcode trên máy Windows hiện tại | NOT RUN. |
| SePay Test Mode trực tiếp | Chưa có thông tin tài khoản Test Mode | NOT RUN. HTTP fixture kiểm hợp đồng adapter, idempotency, giao dịch thiếu/thừa/sai mã và phục hồi UUID. |

## Đối chiếu ca nghiệp vụ

| Ca | Phạm vi kiểm được | Tầng |
|---|---|---|
| M01 | Hộ trả 100.000 ₫ và kích hoạt một tháng | API/MySQL và fixture browser |
| M02 | Trả 1.200.000 ₫ cho 12 tháng và phân bổ theo kỳ | API/MySQL |
| M03 | Đơn 2.000.000 ₫, phí 60.000 ₫, hộ hưởng 1.940.000 ₫ | API/MySQL |
| M04 | Hủy sớm đơn 2.000.000 ₫ đã trả trước 600.000 ₫, hoàn 600.000 ₫ | Unit tiền và API/MySQL quyền lợi hủy |
| M05 | Hủy từ 24 đến dưới 72 giờ sau khi trả đủ, hoàn 1.700.000 ₫, hộ 300.000 ₫ | Unit tiền và API/MySQL ranh giới theo lúc yêu cầu |
| M06 | Hủy dưới 24 giờ sau khi trả đủ, hoàn 1.400.000 ₫, hộ 600.000 ₫ | Unit tiền và API/MySQL |
| M07 | Hộ hủy trước phục vụ, hoàn phần đã thu đủ điều kiện | Unit tiền và API/MySQL |
| M08 | Bổ sung trước phục vụ 400.000 ₫ trên đơn 2.000.000 ₫, phí 72.000 ₫, hộ 2.328.000 ₫ | Unit tiền, SQL đổi lịch và thu chênh. Bổ sung sau khi đã bắt đầu chưa triển khai. |
| M09 | Hoàn 500.000 ₫ trên đơn 2.000.000 ₫, phí 45.000 ₫, hộ 1.455.000 ₫ | API/MySQL |
| M10 | Hoàn 500.000 ₫ sau giải ngân, công nợ 485.000 ₫, giảm phí 15.000 ₫ | API/MySQL |
| M11 | Webhook lặp, một giao dịch duy nhất | API/MySQL với fixture của adapter. SePay trực tiếp `NOT RUN`. |
| M12 | Tiền tới sau hết hạn, giữ chưa phân bổ, không mở lại đơn | API/MySQL với cả Mock và fixture adapter |
| M13 | Hai Admin đồng thời nhận cùng lệnh, một người thành công | API/MySQL |
| M14 | Tranh chấp trước chi, khóa khoản đúng đơn trong lệnh nhóm | API/MySQL và bộ cổng chạy lại |
| M15 | Chỉ check-in và hộ xác nhận, chưa đủ điều kiện chi | API/MySQL |
| M16 | Một bên xác nhận và đủ căn cứ sau 72 giờ | API/MySQL, kiểm cả việc gửi lặp không đặt lại bộ đếm |
| M17 | Hai bên chưa xác nhận sau 5 ngày, vào hàng đợi ngoại lệ | API/MySQL |
| M18 | Hộ hết hạn tiếp tục xử lý đơn cũ và nhận tiền đủ điều kiện | API/MySQL và bộ cổng chạy lại |

Đây là đối chiếu gộp theo nghiệp vụ. Ảnh Chrome theo dõi cùng khoản hoàn 20.000 ₫ giữa khách và Admin, kèm giao dịch No-show thứ hai để hộ xem lệnh 120.000 ₫. Các chặng còn lại được kiểm trong API và cơ sở dữ liệu theo từng ca.

## Số liệu đối chứng

- Bộ số chuẩn của phép tổng hợp và kết xuất CSV dùng 50 × 100.000 ₫ phí định kỳ, 400.000.000 ₫ × 3% phí giao dịch và 10.000.000 ₫ chi phí. Kiểm được 5.000.000 ₫ phí kỳ, 12.000.000 ₫ phí giao dịch, 17.000.000 ₫ doanh thu, 7.000.000 ₫ lợi nhuận trước thuế. Bút toán điều chỉnh ngày sau xuất ở đúng kỳ và chưa phải tiền đã hoàn. Đây là Unit, không phải 50 hồ sơ được dựng trên UI.
- Bộ tích hợp SQL kiểm báo cáo tiền chuyển 120.000 ₫, phải hoàn đúng 120.000 ₫, ghi nhận và thanh toán chi phí 10.000.000 ₫, đồng thời tạo chính sách có một yêu cầu thắng và một yêu cầu bị xung đột. [Đối chứng JSON và TAP](evidence/stage07).
- Chrome và CSV Admin đối chiếu tiền vào 820.000 ₫, tiền hoàn 20.000 ₫, giải ngân 120.000 ₫ và phí kỳ nhận trước 100.000 ₫. [CSV Admin](evidence/stage07/bao-cao-admin.csv) · [CSV khách](evidence/stage07/chung-tu-khach.csv)
