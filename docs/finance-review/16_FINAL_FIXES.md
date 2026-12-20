# Đợt chỉnh sửa cuối sau Phase 07

Ngày 15/12/2026, giờ Việt Nam. Ba ảnh DC-000005 và đối chứng DC-000006 dùng chung một schema MySQL cô lập với Migration 016 và nguồn Mock. Ảnh bổ sung từ lượt chạy lại dùng cùng kịch bản mẫu trên schema thử mới. Mốc bàn giao `review/finance-phase07` vẫn ở `7e858ad444ac0aa62870e73c02f5c483a486e265`.

## Lỗi và kết quả chỉnh sửa

Các mã FIN dưới đây dùng để tra cứu trong đợt nghiệm thu.

| Mã | Trước chỉnh sửa | Sau chỉnh sửa | Mã nguồn và đối chứng |
|---|---|---|---|
| FIN-01 | DC-000005 còn hiện chờ quyết toán sau khi quyết toán và giải ngân. | `financeStatus` bám sáu trạng thái độc lập. Với DC-000005, phục vụ là `COMPLETED` và quyết toán là `SETTLED`. Khoản giải ngân đã ghi nhận trong Mock. Khách thấy tiến trình phục vụ và hoàn của mình. | [Nguồn trạng thái](../../backend/src/finance/booking-state.js) · [Phép chiếu danh sách và chi tiết](../../backend/src/bookings/service.js) · [Trước](evidence/handoff-07-2026-12-15/admin/A06-02-phieu-quyet-toan.png) · [Khách](evidence/final-fixes-2026-12-15/guest/FIN01-DC000005-cung-don.png) · [Hộ](evidence/final-fixes-2026-12-15/host/FIN01-DC000005-cung-don.png) · [Admin](evidence/final-fixes-2026-12-15/admin/FIN01-DC000005-cung-don.png) |
| FIN-02 | DC-000006 đã hoàn nhưng tín hiệu chờ quyết toán dễ gây hiểu nhầm. Chứng từ chưa làm rõ ngày ghi nghĩa vụ và ngày hoàn. | Khách thấy khoản hoàn trước. Một đơn có thể đã hoàn đủ và vẫn chờ chốt sổ. Quyết toán với cùng căn cứ tạo `newRefundVnd=0`. Chứng từ tách quyền được hoàn, giao dịch hoàn, mốc căn cứ, mốc ghi nghĩa vụ, mốc giao dịch Mock và mốc đối soát. | [Sinh chứng từ](../../backend/src/finance/documents.js) · [Test MySQL](../../backend/test/integration/bookings.test.js) · [Trước](evidence/handoff-07-2026-12-15/guest/K09-huy-va-hoan-tien-01.png) · [Sau khi hoàn](evidence/final-fixes-2026-12-15/guest/FIN02-DC000006-hoan-du.png) · [Chứng từ](evidence/final-fixes-2026-12-15/guest/FIN02-DC000006-chung-tu.png) |
| FIN-03 | Sau check-in, hộ thiếu luồng bổ sung dịch vụ. Các thẻ phương án chưa chỉ rõ vai cần phản hồi. | Hộ chọn dịch vụ và khung giờ từ catalog, nhập số lượng và xem giá do API tính. Khách thấy giá cũ, giá mới và phần chênh lệch. Sau khi trả đủ, hạng mục mới đi vào quyết toán. Từ chối hoặc hết thời hạn giải phóng phần giữ tạm. Nhãn hiển thị theo `waitingOn`. | [Đề xuất và giữ lịch](../../backend/src/customers/proposals.js) · [Áp khoản bổ sung](../../backend/src/finance/payment-repository.js) · [Flutter](../../frontend/mobile-app/tourism_ui/lib/src/live/proposals.dart) · [Test MySQL](../../backend/test/integration/bookings.test.js) |
| FIN-04 | Hộ lọc trong 25 lệnh mới nhất, thiếu phân nguồn và khó xác định căn cứ bù trừ. | Bộ lọc ngày và trạng thái thực hiện tại MySQL. Sổ trực tiếp, tài chính qua Nếp và tổng hợp tách số dư tại thời điểm tra cứu với dòng tiền trong kỳ. Bảng kê theo đơn thể hiện tiền trước phí, phí, điều chỉnh, bù trừ và số thực nhận. Hộ xem, từ chối, thu hồi hoặc báo sai lệch theo quyền và tình trạng sử dụng chấp thuận. | [Báo cáo hộ](../../backend/src/households/workspace.js) · [Lệnh chi](../../backend/src/finance/outbound-repository.js) · [Bù trừ](../../backend/src/finance/debt.js) · [Trước](evidence/handoff-07-2026-12-15/host/H10-cong-no-01.png) · [Hàng đợi Admin](evidence/final-fixes-2026-12-15/admin/FIN04-cong-no-cho-xu-ly.png) |
| FIN-05 | Các nhóm tài chính Admin nằm trong Modal. Lãi dương và âm được vẽ cùng chiều. | Dashboard vận hành và trang tài chính độc lập trên Sidebar. Công nợ và ngoại lệ lệnh chi có căn cứ, thời hạn và thông tin người xử lý khi đã ghi nhận. Biểu đồ lãi âm nằm bên trái trục 0, lãi dương bên phải. | [Trang Admin](../../frontend/admin-web/src/FinancePages.jsx) · [Biểu đồ](../../frontend/admin-web/src/FinanceDashboard.jsx) · [Trước](evidence/handoff-07-2026-12-15/admin/A03-doanh-thu-chi-phi-loi-nhuan.png) · [Dashboard](evidence/final-fixes-2026-12-15/admin/FIN05-dashboard-tai-chinh.png) · [Lợi nhuận âm](evidence/final-fixes-2026-12-15/admin/FIN05-loi-nhuan-am.png) |
| FIN-06 | Xuất CSV theo trang, giao dịch ưu tiên mã kỹ thuật, tìm hợp tác chủ yếu bằng mã hộ. | Dòng tiền vào ưu tiên mã đơn, chủ thể, mục đích và số tiền. Các danh sách phân trang có xuất trang và xuất hết con trỏ theo bộ lọc. Hợp tác lọc theo tên, mã, trạng thái và ngày gia hạn. | [Giao dịch và hợp tác](../../frontend/admin-web/src/FinanceConsole.jsx) · [Phân trang](../../frontend/admin-web/src/finance-pagination.js) · [Trước](evidence/handoff-07-2026-12-15/admin/A04-giao-dich-tien-vao.png) · [Sau](evidence/final-fixes-2026-12-15/admin/FIN06-giao-dich-va-csv.png) |
| FIN-07 | Phát hiện khi kiểm thử hoàn lần hai sau giải ngân. Khoản công nợ mới có thể nhận lại mã của khoản cũ đã trả đủ, khiến lần thu thứ hai không phân bổ được. | Khi mã còn hạn đã đủ tiền, hệ thống cấp mã cho công nợ mới. Mã còn hạn và chưa trả đủ tiếp tục dùng cho phần còn lại. Hai lượt hoàn xuất hiện thành hai giao dịch riêng trong chứng từ. | [Tạo mã công nợ](../../backend/src/finance/debt.js) · [Kiểm thử hoàn nhiều lần](../../backend/test/integration/bookings.test.js) |

## Quy tắc còn cần chủ dự án chốt

- Mẫu phụ phí bổ sung dùng giá niêm yết, sức chứa và khung giờ đã mở, tối đa 20 hạng mục trong đơn. Cửa sổ phản hồi của đề xuất giới hạn bởi giờ bắt đầu dịch vụ mới, giờ kết thúc đơn đang phục vụ và tối đa 30 phút. Các mốc này giúp khách có thời gian thanh toán và giúp hộ giải phóng phần giữ tạm đúng hạn. Khoản bổ sung không áp lại voucher của đơn cũ.
- Đơn đã trả trước nhưng quá hạn trả phần còn lại đi theo `BALANCE_EXPIRED`. Scheduler gửi một nhắc trong 2 giờ trước hạn. Khi quá hạn và chưa có hoạt động phục vụ, hệ thống đóng đơn và ghi quyền hoàn phần thực thu đủ điều kiện. Nếu đã có dấu vết phục vụ, hệ thống chuyển sang xác minh. Chính sách 24/72 giờ áp dụng hủy tự nguyện theo mốc đề nghị hủy. Cần chốt riêng trường hợp cho gia hạn thanh toán, chi phí cơ hội của hộ, xử lý phần đã phục vụ và SLA xác minh.
- Voucher tiếp tục hỗ trợ một mã cố định hoặc phần trăm theo hộ, có hiệu lực, trần, lượt và ngân sách. Hộ tài trợ thì phí giao dịch tính trên giá trị sau giảm. Nếp tài trợ thì giữ nguồn tài trợ riêng và tính phí theo giá trị đủ điều kiện phục vụ. Quyền hoàn khách giới hạn theo phần khách đã trả. Luồng đã chi giữ căn cứ tài trợ trong lịch sử. Điều chỉnh công nợ và giảm phí thực hiện qua phiên bản quyết toán. Việc thu hồi hoặc phân bổ lại ngân sách tài trợ sau khi đã sử dụng cần quyết định riêng. [Số đối chứng hai nguồn](evidence/stage07/finance-assertions.json)
- Tách tổng giá trị đơn tạo trong kỳ, doanh thu ghi nhận, tiền thực vào và số dư tại thời điểm tra cứu. Báo cáo tổng hợp của hộ cộng dòng tiền thực nhận theo từng nguồn và trừ các khoản đã chi tương ứng. Nghĩa vụ phải trả và số đã giải ngân có vị trí riêng.

## Giới hạn nghiệm thu

- Hồi quy MySQL đạt 245/245 theo từng ca. Lượt chính qua 226 ca trước nhóm migration. Sau khi Docker bị ngắt, chạy lại 17 ca migration và schema cùng 2 ca giao dịch đồng thời. Bốn ca tài chính chuyên sâu và 15 ca yêu cầu khách chạy lại độc lập. Backend unit đạt 137/137, React Admin đạt 12/12 và Flutter đạt 99/99 ca dùng chung, cộng một ca khởi động cho mỗi ứng dụng. [Log theo lượt](evidence/final-fixes-2026-12-15/logs/)
- SePay Test Mode trực tiếp, Android trên thiết bị và giả lập được ghi `NOT RUN` khi thiếu môi trường tương ứng. Chứng từ hiện tại là chứng từ nghiệp vụ Mock hoặc Sandbox. Chứng từ ngân hàng, PDF và hóa đơn điện tử cần phạm vi riêng.
- Scheduler Mock xử lý hết hạn, nhắc thanh toán còn lại, xác minh phục vụ, gom các lệnh đủ điều kiện theo cấu hình và phân bổ kỳ phí. Lịch nghỉ lễ, nhắc gia hạn và tranh chấp theo SLA và xác minh sao kê thật còn thiếu. [Điều kiện vận hành](FINANCE_PRODUCTION_GAPS.md)
- Môi trường minh chứng chỉ dùng tài khoản và số tiền thử. DB chính, chính sách tài chính và dữ liệu Voucher được bảo toàn. Bộ tài liệu dừng để chủ dự án nghiệm thu.

## Chạy bản Android trên Windows

Từ thư mục gốc repo, chuẩn bị Flutter SDK, JDK của Android Studio và Android SDK. `PUB_CACHE` mặc định nằm dưới `%LOCALAPPDATA%\Pub\Cache`. Script lấy nguồn từ checkout hiện tại, tạo thư mục ASCII trên cùng ổ với Pub Cache, loại trừ cache và `local.properties` cũ, rồi xuất hai APK debug vào `.cache\android-apk`. Cách này tránh lỗi Gradle/Kotlin khi đường dẫn dự án và package cache nằm khác ổ. Nếu `pub get` chỉ dừng vì thiếu symlink Windows nhưng tạo đủ metadata Android, script tiếp tục với `--no-pub`. Có thể bật Windows Developer Mode để hỗ trợ đầy đủ symlink trên máy phát triển.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-mobile-apk.ps1 -ApiBaseUrl http://10.0.2.2:5074/api/v1
```

`10.0.2.2` dành cho Android Emulator. Khi thử trên điện thoại thật, dùng địa chỉ API thử mà thiết bị truy cập được. Kiểm tra máy nhận thiết bị bằng `adb devices -l` trước khi cài APK. [Script build](../../scripts/build-mobile-apk.ps1)

Hai bản debug build thành công từ checkout này sau khi chuyển Pub Cache và thư mục build sang ổ còn chỗ, giảm heap Gradle xuống 2 GiB và giới hạn hai worker. Dùng `-GradleHeapGiB 2` nếu Java báo thiếu bộ nhớ. Có thể đặt `$env:PUB_CACHE` tới ổ còn trống trước khi chạy để script tự chọn cùng ổ. Kết quả build và kiểm thử trên thiết bị được theo dõi riêng.

## Tập tin minh chứng

- [Ảnh chạy thật và số liệu](evidence/final-fixes-2026-12-15/) · [Bộ ảnh trước chỉnh sửa](evidence/handoff-07-2026-12-15/)
- [Ba vai và hai đơn đối chứng (JSON)](evidence/final-fixes-2026-12-15/finance-assertions.json)
- [CSV báo cáo Admin](evidence/final-fixes-2026-12-15/bao-cao-admin.csv) · [CSV chứng từ khách](evidence/final-fixes-2026-12-15/chung-tu-khach.csv) · [CSV đối soát lệnh giải ngân](evidence/final-fixes-2026-12-15/doi-soat-lenh-chi.csv)
- [Hộ mở đề xuất phụ phí](evidence/final-fixes-2026-12-15/host/FIN03-DC000003-them-dich-vu.png) · [Hộ xem báo cáo tổng hợp](evidence/final-fixes-2026-12-15/host/FIN04-bao-cao-hai-nguon.png)
- [Khách xem phương án phụ phí](evidence/final-fixes-2026-12-15/guest/FIN03-DC000003-phuong-an-bo-sung.png) · [Tổng hợp kiểm thử](evidence/final-fixes-2026-12-15/test-summary.txt) · [Kiểm đếm 86 dòng](evidence/final-fixes-2026-12-15/traceability-counts.json)
- [Activity Center ưu tiên xác minh tài khoản hoàn](evidence/final-fixes-2026-12-15/guest/FIN02-activity-can-xac-minh.png) · [Hai lựa chọn tải CSV trên báo cáo Admin](evidence/final-fixes-2026-12-15/admin/FIN06-bao-cao-va-chung-tu.png)
- [Ma trận 86 yêu cầu](02_REQUIREMENTS_TRACEABILITY.md) · [Mốc Phase 07](15_STAGE_07.md)
