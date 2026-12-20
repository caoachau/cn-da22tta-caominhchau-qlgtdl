# Báo cáo triển khai phân hệ tài chính Nếp

**Ngày rà soát 11/12/2026 · phạm vi repository hiện tại, cổng chính 5000 và MySQL demo cô lập.**

Nếp có sổ thu–hoàn và chi phí do hộ ghi nhận, cùng một luồng **thanh toán mô phỏng** cho booking trực tuyến mới. Chưa có luồng tiền thật của nền tảng. Đối chiếu toàn bộ đặc tả cho thấy khoảng trống lớn nhất nằm giữa thời điểm nhận tiền và lúc đủ căn cứ chi tiền cho khách hoặc hộ.

Mã nguồn và route được rà soát tại working tree, gồm cả file chưa commit. Trạng thái đầy đủ của 86 mục tại [02](02_REQUIREMENTS_TRACEABILITY.md). Bảng sau đối chiếu 30 nhóm nghiệp vụ theo luồng, dữ liệu/API, giao diện, kiểm thử và điều còn thiếu. Tên API viết gọn theo [04](04_API_INVENTORY.md). Tình trạng `NOT RUN` do thiếu tính năng không phải lỗi thực thi.

| # | Nhóm | Hiện trạng và luồng thực tế | Dữ liệu / API / UI | Kiểm chứng và phần thiếu |
|---:|---|---|---|---|
| 1 | Hai loại phí | Chưa có tính hay thu phí định kỳ/phí giao dịch. | Không có bảng hay API tương ứng. | NOT RUN. Cần biểu phí theo hiệu lực và hai nguồn thu riêng. |
| 2 | Hợp tác và kích hoạt | Hộ mở hồ sơ, Admin duyệt, quyền hộ và công khai theo luồng hiện hữu. | `users`, `households`, `content_revisions`; hồ sơ hộ và trang duyệt Admin. | Đã có test phê duyệt hồ sơ. Chưa có ký hợp đồng, xác minh ngân hàng và gate theo khoản phí. |
| 3 | Kỳ thanh toán/gia hạn | Chưa có. | Không có subscription/invoice. | NOT RUN các kỳ 1/3/6/12 và ngày cuối tháng. |
| 4 | SePay | Chưa có tích hợp. | Route Admin giả lập không kết nối nhà cung cấp. | NOT RUN Sandbox/tiền vào thật. |
| 5 | Webhook | Chưa có endpoint webhook. | `POST /admin/bookings/{id}/demo-payments/{intentId}` dùng phiên Admin. | Kiểm idempotency lệnh mock, chưa kiểm payload/chữ ký/ID từ SePay. |
| 6 | Trả trước và balance | Hộ đồng ý rồi mở khoản 30%. Đủ mức trước thì xác nhận. Tạo phần còn lại nếu thiếu tổng đơn. | `booking_payment_intents`, `booking_demo_payment_transactions`; chi tiết cả ba UI. | Demo 400.000 đ = 50.000 + 70.000 + 280.000. Chưa có QR và trả tiền thật. |
| 7 | Thiếu, thừa, sai mã, trùng, quá hạn | Áp tối đa phần còn thiếu; lưu dư hoặc đến muộn vào chưa phân bổ; cùng key không tạo thêm. | Sổ demo, pending review trong admin chi tiết. | IT xác minh thiếu, thừa, lặp đồng thời, sau hết hạn/hủy. Chưa có unmatched theo sao kê và trùng giữa các ID ngân hàng. |
| 8 | Tiền chờ giải ngân | Chưa có dòng tiền chờ hoàn thành hoặc khóa nghĩa vụ. | `appliedVnd` là số đã áp trong demo, sổ hộ là dữ liệu khác. | NOT RUN nghiệp vụ xác lập nghĩa vụ và phân bổ tiền. |
| 9 | Check-in bằng mã | Lịch hiển thị mốc nhận phòng/trả phòng dự kiến. | Workspace agenda và `booking_items`. | Chưa có sinh/xác thực QR/mã, chống gửi lặp và hồ sơ check-in. |
| 10 | Tiến trình hạng mục | Hiển thị hạng mục, thời gian, điều kiện. Lệnh hoàn thành đánh dấu SERVED hàng loạt cho mục chưa chốt. | `booking_items.outcome`, `complete`, chi tiết hộ/khách. | IT booking hoàn thành, chưa có thao tác từng mục hoặc phần không phục vụ. |
| 11 | Hoàn thành hai chiều | Hộ bấm hoàn thành sau giờ kết thúc. Demo thêm điều kiện trả đủ. | `bookings`, hoạt động và lịch sử. | Kiểm luồng cũ; chưa có xác nhận khách hoặc chờ xác nhận hợp lệ. |
| 12 | Hoàn thành tự động | Scheduler quản lý hold và phương án. | `expireHolds`, `expireRequestProposals`. | Test hết hạn giữ. NOT RUN 72 giờ, 5 ngày và căn cứ phục vụ. |
| 13 | Hủy và hoàn | Khách gửi hủy, hộ xác nhận, chỗ giải phóng. Hộ ghi thỏa thuận và hoàn tiền riêng. | `schedule_requests`, `financial_entries`; Flutter khách/hộ và Admin xem. | Kiểm khóa, hết hạn, idempotency, hạn mức hoàn. Thiếu tỷ lệ theo giờ, tự tạo khoản hoàn và lệnh chuyển. |
| 14 | Trễ, vắng, dời lịch | Có đổi lịch đơn thường theo đề xuất. `NO_SHOW` chỉ có trạng thái dữ liệu. | `booking_proposals`, `reservation_sets`, `booking_items`; màn trao đổi. | IT reschedule và khóa lịch. Chưa có xác minh vắng mặt hay tính bồi hoàn. |
| 15 | Điều chỉnh và tiền bổ sung | Đổi ngày/giờ giữ tập hạng mục cũ, báo giá và chọn set mới. Đơn demo bị chặn đổi lịch. | `change-requests`, `proposals`, `accept`; Flutter hai vai. | IT phiên bản, giữ lịch cũ, hết hạn và race. Chưa có thêm hạng mục/phụ phí thanh toán sau đặt. |
| 16 | Tranh chấp và bằng chứng | Phản ánh hỗ trợ vào Admin, có tình trạng và phản hồi văn bản. | `complaints`, `activity_events`, chat; Flutter khách và React Admin. | IT tạo/giải quyết/quyền. Chưa có hồ sơ chứng cứ và khóa nghĩa vụ tiền. |
| 17 | Quyết toán | Chưa có. | Không có `settlement` hoặc payout payable. | NOT RUN tách tiền khách, tiền hộ, phí và bồi thường sau dịch vụ. |
| 18 | Phí giao dịch | Không có hàm 3% hay snapshot biểu phí. | Giá trị booking dùng báo giá, không tính phí nền tảng. | NOT RUN 60.000/72.000/45.000 đ. |
| 19 | Chi bán tự động | Admin chỉ có ghi giả lập tiền vào và xem sổ. | Không có refund/payout order. | NOT RUN claim lệnh, ghi chuyển khoản, kết quả chưa rõ. |
| 20 | Giải ngân tổng hợp | Chưa có. | Không có batch/lệnh chi hộ. | NOT RUN khóa và tổng hợp nghĩa vụ khác đơn. |
| 21 | Hoàn sau giải ngân | Chưa có. | Sổ hộ có REFUND nhưng không truy dấu tới payout. | NOT RUN tính lại phí và tiền thu hồi. |
| 22 | Công nợ | Chưa có. | Không có receivable/debt recovery. | NOT RUN bù trừ kỳ sau và thu hồi. |
| 23 | Dự phòng | Chưa có. | Không có ledger quỹ tách riêng. | NOT RUN chia quỹ và giám sát thanh khoản. |
| 24 | Voucher | Có mục giao diện/thiết kế chưa khả dụng. | `MissingFeature.vouchers`; chưa có API và bảng voucher. | Không có giao dịch voucher. Chưa tách nguồn tài trợ. |
| 25 | Financial Ledger | Có sổ append của hộ và sổ nhận/phân bổ demo. Đảo qua dòng liên kết. | `financial_entries`, intent và transactions demo; xem trong chi tiết và sổ Admin/hộ. | IT hạn mức, retry, reversal, branch rollback. Chưa có ledger nghĩa vụ và sổ dòng tiền Nếp. |
| 26 | Đối soát ngân hàng | Admin đọc số hộ tự ghi và xem chênh demo từng đơn. | `GET /admin/financial-entries`, chi tiết demo. | Kiểm cột hiển thị; không có import sao kê, matching hoặc chốt đối soát. |
| 27 | Doanh thu, chi phí, lợi nhuận | Hộ có tổng đơn, giá trị đơn hoàn thành, thu/hoàn, ghi và vô hiệu chi phí, thu ròng. | `household_expenses`, `workspace/report`, màn Báo cáo và chi phí. | IT chi phí, kỳ báo cáo, phân quyền. Không có doanh thu/chi phí/lợi nhuận của Nếp; thu ròng hộ không tự xác nhận là lợi nhuận. |
| 28 | Chứng từ, báo cáo | Xem dòng sổ, lịch sử đơn và báo cáo vận hành hộ. | Sổ tiền và báo cáo workspace; xem theo đơn/hộ/khoảng ngày. | Kiểm API/UI. Thiếu chứng từ hoàn/giải ngân/quyết toán và báo cáo nền tảng. |
| 29 | Quyền và gian lận | Kiểm JWT, phiên tài khoản, owner, booking scope, unique, idempotency, lịch sử. | Auth, bookings, workspace, admin và activity events. | IT khách khác bị từ chối và khách không ghi demo. Chưa có kiểm soát phê duyệt lệnh, xác minh tiền và fraud nghiệp vụ. |
| 30 | Đồng bộ ba vai | Cùng record booking và payment DTO, feed yêu cầu làm mới, nhật ký Admin/khách/hộ nhất quán. | `changes`, `notifyBooking`, REST chi tiết. | Browser và DB cùng `DC-000001`. Danh sách vẫn dựa vào trạng thái booking, không biểu diễn riêng chờ trả trước; chưa kiểm realtime liên tục cho toàn bộ mốc. |

Các nhóm chưa triển khai không được tính hoàn thành vì có màn đo đạc hoặc demo gần tương tự. [Chi tiết quy trình](05_FINANCIAL_WORKFLOWS.md) · [Kết quả kiểm thử](07_TEST_RESULTS.md) · [Rủi ro](08_RISKS_AND_GAPS.md).
# Mốc thực hiện Giai đoạn 07

Phần triển khai mới và tiêu chí nghiệm thu nằm trong [Báo cáo Giai đoạn 07](15_STAGE_07.md), [Kết quả nghiệm thu](FINAL_FINANCE_ACCEPTANCE.md) và [Ma trận kiểm thử](FINAL_FINANCE_TEST_MATRIX.md). Phần dưới ghi hiện trạng ở kỳ rà soát ban đầu.
