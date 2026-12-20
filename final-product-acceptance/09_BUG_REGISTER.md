# F3 · Danh sách lỗi

## Source Freeze · Kết quả khắc phục và rà soát

- `F3.2-P03-01` đã sửa chỗ làm mới khi quay lại từ Hợp tác và gia hạn. Ca UI xác nhận trạng thái làm mới, rời hai màn khi yêu cầu tải còn chờ, và 0 `pageerror` trong hành trình đến khách đặt. Log có stack của F3.2 được giữ. [Đối chứng sau sửa](evidence/freeze/onboard-retry-freeze-cooperation-navigation.json) · [Log trước sửa](evidence/f32/onboard-diagnose.log)
- `SF-R01` là phát hiện tĩnh ngoài đường Hợp tác. Khi quay lại từ trang Tài chính và giải ngân, `_HostOutboundEntryState` có callback cùng mẫu tại `booking_outbound.dart:657`. Chưa có ca tái hiện UI độc lập và chưa sửa trong phạm vi được duyệt.
- `SF-T01` là quan sát ở console của Flutter Web debug khi tự động nhập liệu. Flutter Services bắt một assertion liên quan phần tử nhập văn bản của trình duyệt. Ca vẫn hoàn tất và không có sự kiện `pageerror`. Giữ log, chưa có tái hiện độc lập hoặc xác nhận trên thiết bị thật. [Log](evidence/freeze/onboard-retry.log)

## F3.2 · Xử lý đường lập lệnh Admin

**F3.1-P02-01 đã khắc phục.** Giải ngân có mục Khoản chờ giải ngân và Danh sách lệnh giải ngân. Từ chi tiết đã quyết toán, Admin mở được đúng đơn và hộ. Bước xem lại đối chiếu điều kiện, người nhận đã xác minh và phiên bản quyết toán trước khi lập lệnh. Đã kiểm qua UI đến lúc sổ hộ hiển thị 388.000đ. [Đối chứng](evidence/f32/final-prove-payout-ledger-f32-payout-proof.json) · [Kịch bản kiểm](06_CROSS_ROLE_E2E_RESULTS.md)

| Mã | Mức và vai | Tái hiện, mong đợi | Thực tế và vị trí mã | Xử lý |
|---|---|---|---|---|
| F3.2-P03-01 | P3 · Hộ · Flutter Web debug | Vào Quản lý → Hợp tác và gia hạn → quay lại. Kỳ vọng tải lại trạng thái hợp tác mà không phát sinh lỗi. | Flutter debug ghi page error từ `_HostCooperationEntryState`, dòng callback `setState(() => current = ... )` trong `host_cooperation.dart:51`. Callback trả `Future` thay vì cập nhật đồng bộ. Ca đi tiếp hết nghiệp vụ đến khách tạo đơn nhưng FAIL assertion page error. [Log có stack](evidence/f32/onboard-diagnose.log) · [Đơn kiểm chứng](evidence/f32/onboard-verified-f32-onboarding-proof.json) | Ghi nhận ngoài phạm vi chỉnh sửa đã duyệt của luồng Hợp tác. |

## F3.1 · Phát hiện ngoài phạm vi chỉnh sửa

| Mã | Mức · vai · điều kiện | Tái hiện và kỳ vọng | Thực tế và vị trí mã | Xử lý |
|---|---|---|---|---|
| F3.1-P02-01 | P2 · Admin · Mock, có đơn đã quyết toán và đủ điều kiện chi | Chốt quyết toán → Tài chính → Giải ngân. Kỳ vọng vào được danh sách khoản phải trả hộ, chọn đơn và lập lệnh. | Trang Giải ngân mở thẳng danh sách lệnh. API số dư xác nhận còn 388.000 đồng đủ điều kiện. Nhánh `payout` có nút lập lệnh trong `OutboundFinance.jsx`, nhưng `FinancePages.jsx` mở tab `orders` và ẩn nhóm chuyển tab trong chế độ `embedded`. [Ảnh Admin](evidence/f31/f31-payout-admin-navigation.png) · [Lượt xác minh](evidence/f31/verify-payout.log) | Chờ chủ dự án quyết định. Kiểm thử tạo lệnh qua API cô lập, sau đó Admin nhận xử lý, ghi giao dịch Mock và đối soát trên web. |

## Bằng chứng F1–F3 trước chỉnh sửa

Kết quả sửa bốn lỗi đã được duyệt nằm trong hồ sơ F3.1. Các lỗi kịch bản bên dưới được giữ để đối chiếu log FAIL ban đầu. [Cập nhật F3.1](10_FIX_AND_APPROVAL_REGISTER.md)

| Mã | Mức · vai · điều kiện | Tái hiện và kỳ vọng | Thực tế, nguyên nhân và ảnh hưởng | Xử lý |
|---|---|---|---|---|
| F3-P02-01 | P2 · Hộ · Flutter Web debug, H05, 360 px | Đăng nhập H05 → Dịch vụ → Trải nghiệm → xem giá. Kỳ vọng giá theo mẫu “Từ 134.000đ”. | Hiển thị “T? 134.000đ”. Chuỗi giá gõ sai trong management.dart dòng 1186. API giữ đúng số tiền và quote. Ảnh hưởng thẻ trải nghiệm hộ. [Ảnh](evidence/household-experiences-360.png) | Sửa đúng tiền tố và thêm đối chứng widget ở cùng màn, yêu cầu duyệt mã. |
| F3-P02-02 | P2 · Hộ · Flutter Web debug, H05, 360 px | Mở thẻ trải nghiệm đang cung cấp. Kỳ vọng đọc đủ trạng thái, đồng thời nút Lịch còn bấm được. | Nhãn hiển thị cụt “Đang cung c…”. Cột nội dung thẻ hẹp khi cùng dòng với nút Lịch. Nguồn bố cục thuộc management.dart. Ảnh hưởng khả năng nhận biết trạng thái. [Ảnh](evidence/household-experiences-360.png) | Đề nghị điều chỉnh bố cục nhãn trong chính thẻ ở màn hẹp. Kiểm 360/390/430 sau khi chủ dự án duyệt. |
| F3-P02-03 | P2 · Khách · Flutter Web, schema fixture cô lập, giỏ đang xem khi hộ cập nhật giá | Thêm phòng giá 400.000đ, hộ chỉnh giá 450.000đ rồi khách bấm Kiểm tra và lấy báo giá. Kỳ vọng giữ chênh lệch cho khách đọc và yêu cầu đồng ý lại. | Trong lượt chạy lại, giỏ hiện 450.000đ, ô đồng ý bị bỏ chọn và nút gửi bị khóa, nhưng thông báo 400.000đ → 450.000đ biến mất. Trong bookings.dart, refresh nền cập nhật priorTotals, rồi getQuote dùng lại tổng vừa cập nhật để so. [Ảnh](evidence/customer-quote-recheck.png) · [Log](evidence/hold-replay.log) | Đề xuất giữ giá mà khách đã xem để đối chiếu cho tới khi khách chấp nhận lại. Kiểm cả lần refresh tự động và thủ công. Chờ duyệt sửa mã. |
| F3-P02-04 | P2 · Hộ · Flutter Web debug, bước chuẩn bị bản hồ sơ hoặc nội dung | Mở màn xem lại, sang bước chuẩn bị thêm, rồi quay về. Kỳ vọng tải lại bản nháp và không có lỗi trình duyệt. | Đã tái hiện hai lượt. Stack chỉ tới _SubmissionReviewState.prepare. Trong management.dart:299, callback dạng gán trả Future vào setState; Flutter debug báo lỗi. Các bước gửi duyệt và mở bán vẫn đi hết trong test. [Log có stack](evidence/onboarding-observe.log) · [Ảnh phòng công khai](evidence/playwright-public-room.png) | Dùng callback đồng bộ và gán Future vào trường trong thân callback, giữ kiểm mounted và epoch. Kiểm ảnh, phương thức bán, quay lại và gửi duyệt. Chờ duyệt sửa mã. |
| F3-P03-01 | P3 · Khách/Hộ · dữ liệu H05-S05 | Tìm hoặc mở trải nghiệm đạp xe. Kỳ vọng nhãn mô phỏng một lần. | Trước sửa lặp “mô phỏng (mô phỏng)” do tên seed. [Baseline](../task2-data-implementation/KNOWN_LIMITATIONS.md) | Đã sửa bằng revision 153. Bản mới đi qua duyệt, giá offer giữ nguyên. [JSON](evidence/f1-results.json) |

## Các lỗi kịch bản hoặc môi trường

| Mã | Tái hiện và nguyên nhân | Xử lý và bằng chứng |
|---|---|---|
| F3-T01 | Cụm booking dùng nhiều fixture cùng tên “Phòng Booking A”. Bài về mất phản hồi dừng ở strict locator trước khi tạo đơn. Các lượt sau đòi thêm bộ chọn cho URL có query trong mô phỏng đứt phản hồi. | Gắn hậu tố riêng, chặn theo pathname. Ca độc lập PASS với đúng một POST, trả RECORDED khi đối chiếu cùng khóa và mở đơn đã tồn tại. Phép thử gốc vẫn FAIL ở bước so giá do F3-P02-03. [Lượt gốc](evidence/playwright-booking.log) · [Lượt giá](evidence/hold-replay.log) · [Ca mất phản hồi](evidence/hold-recovery-pathname.log) |
| F3-T02 | Bài gia nhập tìm “Giờ kết thúc” ở biểu mẫu đang dùng thời lượng mặc định 120 phút. Trường cũ đã không còn ở bước mặc định. | Kịch bản mới kiểm công tắc thời lượng mặc định, giữ assertion mở lịch và đọc API công khai. [Lượt gốc](evidence/playwright-mock.log) · [Chạy lại](evidence/onboarding-replay.log) |
| F3-T03 | Smoke khách dò “Tất cả” và smoke hộ dò tên tab cũ “Dịch vụ của tôi”. | Đổi sang Sắp tới cho đơn tương lai và tab Dịch vụ, xác nhận cả hai PASS UI. Lưu snapshot lỗi trước trong earlierFailures. [Minh chứng](evidence/runtime-ui.json) |
| F3-T04 | Bản rà dữ liệu mở nhiều phiên đồng thời gặp 429, và phép đo đầu trùng ngày đã có lịch. | Đổi sang lấy token tuần tự và thử ngày bằng quote thật. Giữ xử lý 409 trong kết quả âm, tìm được ngày khả dụng. [Đối chứng](evidence/f1-results.json) |
| F3-T05 | Lượt MySQL ban đầu bị ngắt cùng phiên làm việc, log dừng sau ca thứ 193, chưa có dòng tổng kết. | Khởi động lại Docker, chạy lại toàn bộ trên cùng commit và schema do harness tạo; lưu cả log cũ. [Hồi quy](11_REGRESSION_RESULTS.md) |
| F3-T06 | Ca phòng đơn Mock dùng nút “Xác nhận nhận khách” của chế độ thu tại hộ. CTA của chế độ Mock là “Đồng ý phục vụ”. | Dùng nút đúng trong lượt sau. Khách, hộ và Admin hoàn thành cùng một đơn Mock. [Lượt đầu](evidence/single-room-mock.log) · [PASS](evidence/single-room-mock-final.log) |
| F3-T07 | Lượt gia nhập đã qua các assertion nghiệp vụ và chụp được phòng công khai. Cuối lượt phát hiện một page error tên “Error”, chưa có stack trong log gốc. | Lượt chẩn đoán có stack, phân loại thành F3-P02-04. Giữ FAIL của cả hai lượt. [Lượt cô lập](evidence/onboarding-isolated.log) · [Lượt chẩn đoán](evidence/onboarding-observe.log) |
