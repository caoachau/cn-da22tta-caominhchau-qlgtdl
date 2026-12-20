# F2 · Kiểm chứng 12 hành trình

## Source Freeze · Đăng ký, kích hoạt hộ và khách đặt dịch vụ

**PASS UI với thanh toán Mock.** Khách tạo tài khoản và gửi hồ sơ hộ qua Flutter. Admin duyệt hồ sơ. Hộ chấp thuận thỏa thuận, gửi tài khoản, Admin xác minh và mô phỏng đóng phí. Hộ tạo và gửi dịch vụ, Admin duyệt, hộ mở khung bán. Khách khác mở dịch vụ và gửi yêu cầu giữ chỗ 150.000đ. Hộ đọc lại đúng mã đơn. API chỉ chuẩn bị danh mục thử và đọc đối chiếu trạng thái.

Khi quay lại mục Quản lý, mục Hợp tác và gia hạn hiển thị Đang hoạt động. Kịch bản giữ hai yêu cầu tải khi hộ rời trang Hợp tác và chuyển khỏi Quản lý, rồi thả phản hồi. Mở lại cho thấy hợp tác `ACTIVE`, thỏa thuận, tài khoản nhận tiền và kỳ phí khớp trước đó. Assertion sự kiện `pageerror` của hành trình đạt. [Log Playwright](evidence/freeze/onboard-retry.log) · [Đối chứng rời màn hình](evidence/freeze/onboard-retry-freeze-cooperation-navigation.json) · [Đơn phát sinh](evidence/freeze/onboard-retry-f32-onboarding-proof.json)

## F3.2 · Phạm vi kiểm tra

| Hành trình | Phạm vi UI cần kiểm | Đối chứng |
|---|---|---|
| Giải ngân | **PASS UI Mock** cho các bước sau phục vụ. Quyết toán, xem đúng khoản, xem lại người nhận, lập lệnh từ Admin, ghi chuyển Mock, đối soát, đọc sổ Flutter hộ. | 400.000đ trước phí, 12.000đ phí, 388.000đ giải ngân. Một ca riêng mô phỏng bấm hai lần và mất phản hồi sau khi đã tạo lệnh. Qua tải lại và đăng nhập lại, Admin tìm đúng lệnh với một POST tạo. Môi trường dùng API chuẩn bị đơn và tiền vào ban đầu. [Đối chứng](evidence/f32/final-prove-payout-ledger-f32-payout-proof.json) · [Khôi phục](evidence/f32/final-payout-reload-f32-payout-recovery.json) · [Sổ hộ](evidence/f32/final-prove-payout-ledger-f32-payout-ledger.png) |
| Đăng ký và kích hoạt hộ | **PARTIAL, ca Playwright FAIL vì lỗi Flutter debug.** Flutter gửi hồ sơ, Admin duyệt, hộ chấp thuận thỏa thuận và gửi tài khoản, Admin xác minh và ghi phí Mock, hộ gửi dịch vụ, Admin duyệt, hộ mở lịch, khách gửi đặt chỗ. Các bước nghiệp vụ đều thực hiện bằng UI. | Hộ `ACTIVE`, khung mở công khai, đơn `DC-000001` giá 150.000đ xuất hiện bên hộ. API chuẩn bị danh mục thử và đọc đối chiếu. Khi quay về từ trang Hợp tác và gia hạn, callback làm mới trả `Future` vào `setState`, nên assertion không lỗi trình duyệt vẫn FAIL. [Đối chứng nghiệp vụ](evidence/f32/onboard-verified-f32-onboarding-proof.json) · [Log chẩn đoán](evidence/f32/onboard-diagnose.log) |
| Phụ phí | **PASS UI Mock** cho cả hai nhánh. Sau xác thực khách đến, hộ chọn dịch vụ và lịch, lấy báo giá 150.000đ, gửi đề xuất. Khách quyết định trên Flutter. Nhánh chấp thuận, Admin ghi đủ tiền Mock. | API chuẩn bị đơn, khoản tiền ban đầu và khung giờ khả dụng. API đối chiếu hai vai có thêm hạng mục và tổng 550.000đ khi đồng ý. Từ chối giữ tổng 400.000đ. [Log lượt đạt](evidence/f32/supplement-retry.log) · [Chấp thuận](evidence/f32/supplement-retry-f31-supplement-accept.json) · [Từ chối](evidence/f32/supplement-retry-f31-supplement-reject.json) |

## F3.1 · Chín hành trình ưu tiên

Đối chiếu trên Flutter Web, React Admin và các schema MySQL cô lập. Chuẩn bị fixture và đọc lại số liệu qua API được ghi theo từng hành trình. [Kết quả F3.1](evidence/f31/results.json)

| Hành trình | Kết quả F3.1 | Thao tác và đối chứng |
|---|---|---|
| 1. Phòng, trải nghiệm và bữa theo thực đơn | PASS UI khách/hộ, Admin đối chiếu API | Flutter thêm ba hạng mục, chọn cá kho, lưu ghi chú dị ứng và gửi đơn, hộ xác nhận. API thấy đúng `CONFIRMED`, 635.000 đồng và ba hạng mục. Giỏ trước khi gửi chưa tạo booking. [JSON](evidence/f31/f31-mixed-menu.json) |
| 2. Đăng ký hộ, duyệt, tạo dịch vụ, mở bán | PASS UI ở đăng ký, duyệt hồ sơ, tạo dịch vụ, mở lịch | Flutter tạo tài khoản, gửi hồ sơ kèm điểm và ảnh. Admin duyệt hồ sơ trên web. Hộ tạo phòng và dịch vụ, mở khung 120 phút, sức chứa 10, API công khai có slot. Kích hoạt hợp tác Mock và duyệt nội dung phòng/dịch vụ dùng API trong ca này. [Log](evidence/f31/mock.log) · [Mở lịch](evidence/f31/finish-direct-service-calendar.json) |
| 3. Phụ phí trong lúc phục vụ | PARTIAL UI, hai nhánh đạt kiểm thử | Tạo đề xuất bổ sung qua API hộ. Khách chấp thuận hoặc từ chối qua Flutter. Nhánh chấp thuận, Admin mô phỏng thanh toán 150.000 đồng, cả hai vai đọc lại tổng 550.000 đồng và hạng mục mới. Nhánh từ chối giữ tổng 400.000 đồng và ghi `REJECTED`. [Chấp thuận](evidence/f31/f31-supplement-accept.json) · [Từ chối](evidence/f31/f31-supplement-reject.json) |
| 4. Đổi lịch có chênh lệch | PASS UI trong phạm vi Mock | Khách gửi yêu cầu, hộ gửi phương án, khách chấp thuận, Admin mô phỏng tiền vào. Lịch cũ còn được bảo vệ trước khi áp dụng. Chênh lệch 400.000 đồng và tổng mới 800.000 đồng. [JSON](evidence/f31/f31-adjustment-proof.json) |
| 5. Hủy và hoàn tiền | PASS UI trong phạm vi Mock | Khách yêu cầu hủy, hộ xác nhận, khách điền tài khoản, Admin xác minh rồi lập lệnh, ghi nhận Mock và đối soát. Phòng còn giữ trước khi hộ xác nhận, mở lại sau đó. API ba vai cùng trạng thái `CANCELLED`, khớp tiền hoàn 340.000 đồng và lệnh `COMPLETED`. [Log](evidence/f31/close-refund.log) · [JSON](evidence/f31/f31-refund-proof.json) |
| 6. Đánh giá, hộ phản hồi, Admin duyệt | PASS UI ba vai | Khách gửi đánh giá sau khi hoàn thành. Admin duyệt nội dung khách rồi duyệt riêng phản hồi hộ. API công khai xác nhận từng nội dung chỉ xuất hiện sau lần duyệt tương ứng. [Log](evidence/f31/close-review.log) · [JSON](evidence/f31/f31-review-proof.json) |
| 7. Tranh chấp đơn | PASS UI ba vai trong phạm vi Mock | Khách mở tranh chấp từ chi tiết đơn, hộ gửi phản hồi, Admin ghi quyết định khôi phục nghĩa vụ ban đầu. Cả hai ứng dụng Flutter hiện nội dung xử lý trong tiến trình phục vụ. [Log](evidence/f31/close-dispute.log) · [JSON](evidence/f31/f31-dispute-proof.json) |
| 8. Quyết toán, giải ngân, sổ hộ | PARTIAL UI trong phạm vi Mock | Admin chốt quyết toán 400.000 đồng, phí 12.000 đồng, hộ hưởng 388.000 đồng. Tạo lệnh qua API vì trang Giải ngân thiếu đường vào lập lệnh. Admin tiếp tục ghi chuyển Mock, đối soát và đối chiếu khoản 388.000 đồng trên Flutter hộ. [Phát hiện](09_BUG_REGISTER.md) · [Ảnh Admin](evidence/f31/f31-payout-admin-navigation.png) · [Ảnh sổ hộ](evidence/f31/f31-payout-household-ledger.png) · [JSON](evidence/f31/f31-payout-proof.json) |
| 9. Doanh thu từ đơn trực tiếp | PASS UI hộ | Hộ ghi đơn, nhập khoản thu, mở báo cáo Tiền và kinh doanh, lọc Trực tiếp. UI và API khớp giá trị đơn 400.000 đồng, đã thu và dòng tiền ròng 150.000 đồng. [Log](evidence/f31/close-dispute.log) · [JSON](evidence/f31/f31-offline-report-proof.json) |

## Bằng chứng F1–F3

Cùng commit 027b7731e865b58c7c82e59c49cc62bcb59501a4. Playwright Admin, cụm booking và cụm Mock dùng các schema riêng của harness. Các ca dữ liệu Task 2 chỉ đọc schema chuẩn. Hai nhánh HTTP có run marker riêng và đã dọn schema sau khi ghi JSON. [Lượt Playwright](evidence/playwright-results.json) · [Nhánh onboarding/hoàn thành](evidence/validation-proof-branch.json) · [Nhánh phụ phí/giải ngân/tranh chấp](evidence/validation-final-proof.json)

| Mã | Kết quả | Phạm vi đã kiểm |
|---|---|---|
| E2E-01 | PASS UI, Mock | Khách gửi đơn một phòng từ Flutter, hộ đồng ý phục vụ bằng Flutter, Admin bấm mô phỏng tiền vào và đối chiếu. Cả ba vai khớp mã, trạng thái CONFIRMED và 400.000 đồng. [Ảnh Admin](evidence/one-room-admin-paid.png) · [Đối chứng](evidence/one-room-proof.json) |
| E2E-02 | PARTIAL | UI đã gửi hai phòng + trải nghiệm, hộ xác nhận và Admin thấy đủ ba hạng mục, 1.100.000 đồng. Bữa menu và dị ứng được thử qua ca riêng. Chưa tạo đúng một đơn bốn hạng mục theo mô tả. |
| E2E-03 | PASS UI | Giỏ chung chứa hai hộ, từng nhóm tạo đơn riêng sau khi gửi. Kiểm booking count lúc chưa gửi, đúng item/owner và giữ các nhóm còn lại. |
| E2E-04 | PARTIAL | Nhánh H11 chạy đủ tạo hồ sơ, Admin duyệt, hợp tác Mock, duyệt dịch vụ, mở lịch, quote. Browser đã đăng ký, công bố phòng, mở hai khung, sửa lịch và chặn/gỡ tài nguyên. Có bước qua API để kích hoạt/duyệt. Assertion cuối về page error chưa đạt ở hai lượt, nguyên nhân ở F3-P02-04. [Phòng công khai](evidence/playwright-public-room.png) · [Lượt có stack](evidence/onboarding-observe.log) |
| E2E-05 | PASS UI trong chuỗi phục vụ, Mock | Khách lấy mã → hộ xác thực và ghi kết quả → hộ xác nhận → khách xác nhận, trạng thái COMPLETED. Fixture ban đầu và tiền Mock qua API. [Ảnh hoàn thành](evidence/customer-completed.png) |
| E2E-06 | PASS theo nhánh, UI NOT RUN | BKD031 khách xem và chấp thuận, đóng 98.000 đồng và thêm item; BKD032 từ chối giải phóng giữ; BKD033 SENT. Thời gian các ca phụ phí đặt trong cửa sổ phục vụ của nhánh. |
| E2E-07 | PARTIAL, PASS UI khách/hộ và PASS API Mock | Khách gửi yêu cầu, hộ chốt phương án và khách chấp thuận bằng UI. Kiểm lịch cũ còn giữ và API thanh toán chênh Mock. Lịch mới áp dụng đúng. |
| E2E-08 | PARTIAL, UI hủy và API Mock hoàn | Playwright xác nhận hủy và giải phóng phòng, Admin thấy trạng thái đúng. BKD043 có đối soát hoàn 425.000 đồng trong chuẩn Task 2. Điều phối hoàn qua nút Admin chưa chạy liền mạch trong một ca F2. |
| E2E-09 | PASS theo nhánh, UI viết/duyệt NOT RUN | BKD022/RV01, khách đánh giá, hộ phản hồi, Admin duyệt riêng từng bản, công khai đúng thời điểm. E2E-05 thấy nút Viết đánh giá sau hoàn thành. |
| E2E-10 | PASS theo nhánh, UI NOT RUN | BKD050 doanh thu phục vụ 428.000 đồng, phí 12.840 đồng, giải ngân 415.160 đồng và ba CSV đối chứng. |
| E2E-11 | PASS UI tạo đơn và ghi thu; báo cáo còn PARTIAL | Hộ ghi đơn OFFLINE, xác nhận phòng 400.000 đồng, quote công khai hết chỗ đúng đêm trên đơn, rồi ghi thu trực tiếp 150.000 đồng và đọc lại sổ. Sáu đơn OFFLINE Task 2 có dữ liệu báo cáo API; BKD055 có thu/hoàn. Báo cáo tổng hợp UI ngoài ca này. [Log](evidence/offline-completed.log) |
| E2E-12 | PASS theo nhánh, UI PARTIAL | BKD045 đúng kịch bản, khách mở tranh chấp, hộ trả lời, Admin RESTORE. UI Playwright xác minh phản ánh chung, tách quy trình tranh chấp của đơn. |

Các mã DC ngắn thuộc schema của từng lượt. Mã giống nhau giữa hai schema không đại diện cùng đơn. [Kịch bản tái tạo](../task2-data-implementation/DEMO_RUNBOOK.md) · [Đối chiếu BKD010 chuẩn](evidence/api-and-performance.json)
