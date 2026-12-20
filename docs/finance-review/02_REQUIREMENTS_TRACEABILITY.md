# Đối chiếu Master Specification

Mỗi mục số được đánh giá một lần theo kết quả toàn bộ mục. Một hạng mục có thể chạy mô phỏng vẫn mang trạng thái MOCK. Việc có bảng hoặc enum chỉ là bằng chứng cấu trúc. Phần XXVII có tiêu chí nghiệm thu riêng bên dưới, không cộng vào 86 mục.

Cập nhật khi chốt bàn giao cho mốc 15/12/2026. **63 PARTIAL, 22 MOCK, 1 NOT IMPLEMENTED**. Phạm vi được chấp nhận là Phase 00–07 và đợt chỉnh sửa cuối trên Mock với MySQL cô lập. Hai cột cuối phân biệt mức đáp ứng demo và điều kiện vận hành. [Biên bản chốt bàn giao](FINAL_FINANCE_HANDOVER.md) · [Kết quả và minh chứng đợt cuối](16_FINAL_FIXES.md)

## I. MỤC TIÊU VÀ PHẠM VI

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| I-01 | Mục tiêu xây dựng | **PARTIAL** | Booking, thanh toán thử, hợp tác, xác thực phục vụ và quyết toán có luồng chạy. Mock có hoàn, giải ngân và công nợ. | [Giai đoạn 06](14_STAGE_06.md) | Tích hợp xác minh ngân hàng và vận hành tiền thật. | Có phần chạy được | Chưa nghiệm thu thực tế |
| I-02 | Định hướng trải nghiệm | **PARTIAL** | Cả ba vai dùng chung trạng thái và chứng từ đơn. Tiến trình hoàn hiển thị theo trạng thái nguồn và lệnh. | [Giai đoạn 07](15_STAGE_07.md) | Hoàn thiện kiểm chứng thiết bị và cảnh báo ở Activity Center. | Có phần chạy được | Chưa nghiệm thu thực tế |
| I-03 | Công nghệ sử dụng | **PARTIAL** | Giữ mysql2 và SQL migration. Có adapter Mock và SePay Test Mode theo API v2. | [Giai đoạn 02–03](12_STAGE_02_03.md) | Nghiệm thu SePay Test Mode trực tiếp và vận hành Live. | Có phần chạy được | Chưa nghiệm thu thực tế |

## II. MÔ HÌNH KINH DOANH VÀ DOANH THU

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| II-04 | Mô hình thu phí kết hợp | **PARTIAL** | Phí định kỳ theo kỳ, phí giao dịch theo giá trị dịch vụ đủ điều kiện khi quyết toán Mock. | [Giai đoạn 06](14_STAGE_06.md) | Chốt biểu phí và phát hành chứng từ vận hành. | Có phần chạy được | Chưa nghiệm thu thực tế |
| II-05 | Biểu phí đề xuất | **PARTIAL** | Biểu phí 100.000 đ/tháng và 3% thí điểm có phiên bản. Mức giao dịch được dùng khi quyết toán. | [Giai đoạn 06](14_STAGE_06.md) | Chính sách vận hành và đối soát ngân hàng. | Có phần chạy được | Chưa nghiệm thu thực tế |
| II-06 | Nguyên tắc tính phí | **PARTIAL** | Quyết toán và điều chỉnh phí dựa trên Ledger. Tách thực thu, phí ghi nhận và giảm phí. Voucher tính theo bên tài trợ. | [Giai đoạn 07](15_STAGE_07.md) | Chính sách thuế và hóa đơn khi vận hành. | Có phần chạy được | Chưa nghiệm thu thực tế |

## III. HỢP TÁC VÀ PHÍ ĐỊNH KỲ

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| III-07 | Quy trình đăng ký hợp tác | **PARTIAL** | Sau duyệt hồ sơ, hộ chấp thuận, gửi tài khoản, Admin xác minh, thanh toán thử và được kích hoạt. | [Giai đoạn 02–03](12_STAGE_02_03.md) | Đối chiếu chủ thể với chứng từ pháp lý, xác minh ngân hàng và thanh toán qua Sandbox trực tiếp. | Có phần chạy được | Chưa nghiệm thu thực tế |
| III-08 | Quản lý danh tính hộ dân | **PARTIAL** | Thỏa thuận, tài khoản và kỳ phí gắn chủ thể hộ dân. Không cấp kỳ miễn phí. | [Giai đoạn 02–03](12_STAGE_02_03.md) | Xác minh liên kết nhiều tài khoản nhân viên, nhận diện hộ trùng và vòng đời pháp lý. | Có phần chạy được | Chưa nghiệm thu thực tế |
| III-09 | Kỳ thanh toán | **MOCK** | Kỳ 1/3/6/12 tháng, phí theo phiên bản, gia hạn sớm và muộn giữ đầu mốc Việt Nam. | [Giai đoạn 02–03](12_STAGE_02_03.md) | Nghiệm thu thanh toán kỳ qua SePay Test Mode trực tiếp. | Đạt luồng Mock | Chỉ môi trường thử |
| III-10 | Hết hạn và tạm nghỉ | **PARTIAL** | Chưa kích hoạt, gần hết hạn, hết hạn, tạm nghỉ, đình chỉ và chấm dứt. Kiểm tra đơn mới và bảo toàn cam kết trước đó. | [Giai đoạn 02–03](12_STAGE_02_03.md) | Kiểm thử thí điểm chuyển tiếp trên dữ liệu hộ hiện hữu và vận hành tạm nghỉ. | Có phần chạy được | Chưa nghiệm thu thực tế |
| III-11 | Thỏa thuận hợp tác | **PARTIAL** | Thỏa thuận có phiên bản hiệu lực, bản chấp thuận lưu nguyên văn, có chủ thể và ngày hết hạn riêng. | [Giai đoạn 02–03](12_STAGE_02_03.md) | Bản điều khoản chính thức và xác minh pháp lý khi vận hành. | Có phần chạy được | Chưa nghiệm thu thực tế |

## IV. THANH TOÁN ĐƠN DỊCH VỤ

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| IV-12 | Hình thức thanh toán | **MOCK** | Mock và adapter SePay Test Mode chia sẻ cùng lõi. Hướng dẫn thanh toán thử hiển thị số cần trả và mã tham chiếu. | [Giai đoạn 02–03](12_STAGE_02_03.md) | VietQR an toàn, SePay trực tiếp và Live. | Đạt luồng Mock | Chỉ môi trường thử |
| IV-13 | Tỷ lệ thanh toán trước | **MOCK** | Trả trước và khoản bảo đảm là hai cấu hình. Bảo đảm hủy theo chính sách đặc biệt của dịch vụ hoặc nhóm. | [Giai đoạn 06](14_STAGE_06.md) | Tỷ lệ trả trước linh hoạt theo nhóm và SePay trực tiếp. | Đạt luồng Mock | Chỉ môi trường thử |
| IV-14 | Thời hạn thanh toán | **MOCK** | Giữ hạn trả trước. Phần còn lại được cảnh báo và đóng an toàn nếu quá hạn trước khi phục vụ. | [Giai đoạn 07](15_STAGE_07.md) | Thử trực tiếp thông báo và giao dịch qua SePay. | Đạt luồng Mock | Chỉ môi trường thử |

## V. TÍCH HỢP SEPAY VÀ XÁC THỰC GIAO DỊCH

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| V-15 | Các mục đích thanh toán | **PARTIAL** | Có mã trả trước, trả nốt, trả toàn bộ, phí định kỳ, khoản chênh điều chỉnh và trả công nợ Mock. | [Giai đoạn 06](14_STAGE_06.md) | Kiểm chứng các mục đích với SePay Test Mode trực tiếp. | Có phần chạy được | Chưa nghiệm thu thực tế |
| V-16 | Quy trình tạo thanh toán | **PARTIAL** | Đã tách nghĩa vụ và nhiều mã thanh toán; tính phía backend, có thời hạn và idempotency. | [Giai đoạn 02–03](12_STAGE_02_03.md) | Hướng dẫn VietQR an toàn và nghiệm thu SePay trực tiếp. | Có phần chạy được | Chưa nghiệm thu thực tế |
| V-17 | Xử lý Webhook | **PARTIAL** | Webhook dùng API Key, tìm giao dịch xác thực trên API v2 Sandbox rồi ghi theo UUID. Các ca fixture, trùng và sai môi trường chạy qua adapter. | [Giai đoạn 02–03](12_STAGE_02_03.md) | Kiểm chứng với tài khoản SePay Test Mode. | Có phần chạy được | Chưa nghiệm thu thực tế |
| V-18 | Các tình huống thanh toán bất thường | **MOCK** | Kiểm thử thiếu, thừa, nhiều lượt, trùng, sai mã, đến sau hủy và sau hạn. Khôi phục theo UUID Sandbox. | [Giai đoạn 02–03](12_STAGE_02_03.md) | Kiểm chứng trực tiếp với SePay và quét tự động giao dịch bị bỏ sót. | Đạt luồng Mock | Chỉ môi trường thử |

## VI. QUẢN LÝ KHOẢN TIỀN CHỜ GIẢI NGÂN

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| VI-19 | Nguyên tắc quản lý | **PARTIAL** | Mock tách tài khoản nhận vào, nguồn chưa phân bổ, chờ, đã dành, nguồn trả hộ/khách và công nợ. Dashboard tách số dư và kỳ. | [Giai đoạn 07](15_STAGE_07.md) | Đối chiếu nguồn thu và chi với ngân hàng. | Có phần chạy được | Chưa nghiệm thu thực tế |

## VII. XÁC THỰC QUÁ TRÌNH PHỤC VỤ

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| VII-20 | Tiến trình có xác thực | **PARTIAL** | Chi tiết đơn nối thanh toán, phục vụ, xác nhận, khoản hoàn và trạng thái tiền ra Mock. | [Giai đoạn 06](14_STAGE_06.md) | Chứng từ và trạng thái thực nhận từ ngân hàng. | Có phần chạy được | Chưa nghiệm thu thực tế |
| VII-21 | Xác thực khách đến | **PARTIAL** | Mã 8 số giới hạn theo đơn, hộ, khách, thời hạn, số lần thử và trạng thái thanh toán. Có Admin xác minh ngoại lệ. | [Giai đoạn 04–05](13_STAGE_04_05.md) | Tra cứu xác thực QR nếu cần nhiều hình thức. | Có phần chạy được | Chưa nghiệm thu thực tế |
| VII-22 | Tiến trình từng hạng mục | **PARTIAL** | Có kết quả thực tế từng hạng mục, ghi hàng loạt và ghi phần chưa phục vụ. | [Giai đoạn 04–05](13_STAGE_04_05.md) | Ghi tiến trình theo giờ hoặc hạng mục thay thế trong khi phục vụ. | Có phần chạy được | Chưa nghiệm thu thực tế |
| VII-23 | Bằng chứng phục vụ | **PARTIAL** | Ghi chú và ảnh riêng tư được gắn đơn, hạng mục và thời điểm. Có lịch sử xác nhận, tiền và chính sách. | [Giai đoạn 04–05](13_STAGE_04_05.md) | PDF, video, âm thanh, dẫn chiếu tin nhắn trực tiếp. | Có phần chạy được | Chưa nghiệm thu thực tế |

## VIII. XÁC NHẬN HOÀN THÀNH

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| VIII-24 | Ghi nhận kết quả phục vụ | **PARTIAL** | Hạng mục đủ hoặc phục vụ một phần đưa vào quyết toán theo giá đã chốt. | [Giai đoạn 06](14_STAGE_06.md) | Hạng mục thay thế trong lúc phục vụ, giá gói có quy tắc riêng. | Có phần chạy được | Chưa nghiệm thu thực tế |
| VIII-25 | Xác nhận hai chiều | **PARTIAL** | Khách và hộ có hai xác nhận độc lập, kiểm tra kết quả, thanh toán và tranh chấp. | [Giai đoạn 04–05](13_STAGE_04_05.md) | Tiếp tục kiểm chứng SePay Test Mode và ca phức tạp sau khi có quyết toán. | Có phần chạy được | Chưa nghiệm thu thực tế |
| VIII-26 | Tự động hoàn thành | **PARTIAL** | Nhắc 24/48 giờ. Sau 72 giờ nếu khách xác nhận, có mã check-in và tất cả hạng mục đã phục vụ thì tự hoàn thành. Thiếu căn cứ hoặc quá 5 ngày chuyển Admin. | [Giai đoạn 04–05](13_STAGE_04_05.md) | Tiêu chí căn cứ đủ mạnh để tự hoàn thành khi chỉ hộ xác nhận. | Có phần chạy được | Chưa nghiệm thu thực tế |

## IX. CHÍNH SÁCH HỦY VÀ HOÀN TIỀN

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| IX-27 | Chính sách hủy tiêu chuẩn | **PARTIAL** | Chính sách snapshot, bảo đảm tiêu chuẩn/đặc biệt, mốc 24/72 giờ và thời hạn phản hồi hủy. API quản trị cho chọn dịch vụ hoặc nhóm đặc biệt. | [Giai đoạn 04–05](13_STAGE_04_05.md) | Màn hình quản trị chính sách. | Có phần chạy được | Chưa nghiệm thu thực tế |
| IX-28 | Công thức tính tiền khi hủy | **PARTIAL** | Tính nghĩa vụ hủy theo số khả dụng và tỷ lệ bảo đảm, không thu phí giao dịch trên bồi hoàn. | [Giai đoạn 04–05](13_STAGE_04_05.md) | Phục vụ một phần, voucher và bồi thường bổ sung cần quyết định riêng. | Có phần chạy được | Chưa nghiệm thu thực tế |
| IX-29 | Hủy do hộ dân | **PARTIAL** | Hộ hủy trước phục vụ tạo nghĩa vụ hoàn, có thể đề xuất đổi lịch bằng nghiệp vụ hiện tại. | [Giai đoạn 04–05](13_STAGE_04_05.md) | Các lựa chọn dịch vụ thay thế hoặc bồi thường bổ sung. | Có phần chạy được | Chưa nghiệm thu thực tế |
| IX-30 | Khách đến trễ, không đến hoặc dời lịch | **PARTIAL** | Khách báo trễ, hộ báo vắng sau thời gian chờ, phản hồi và Admin kết luận có căn cứ. | [Giai đoạn 04–05](13_STAGE_04_05.md) | Cấu hình thời gian chờ riêng cho từng loại tài nguyên và dịch vụ. | Có phần chạy được | Chưa nghiệm thu thực tế |
| IX-31 | Trường hợp bất khả kháng | **PARTIAL** | Ghi nhận thời tiết hoặc sự cố trong kết quả; tranh chấp cho phép xác định hoàn theo phạm vi tạm giữ. | [Giai đoạn 04–05](13_STAGE_04_05.md) | Tính trách nhiệm và khoản phí phát sinh do bất khả kháng. | Có phần chạy được | Chưa nghiệm thu thực tế |
| IX-32 | Quy trình hoàn tiền | **PARTIAL** | Chi Mock dùng tài khoản nhận đã xác minh. Khách xem tiến trình, phần đã hoàn, khoản chưa đủ nguồn và chứng từ CSV. | [Giai đoạn 07](15_STAGE_07.md) | Xác minh danh tính và hoàn với ngân hàng. | Có phần chạy được | Chưa nghiệm thu thực tế |

## X. THAY ĐỔI ĐƠN VÀ THANH TOÁN BỔ SUNG

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| X-33 | Các trường hợp thay đổi | **PARTIAL** | Sau check-in, hộ chọn dịch vụ bổ sung từ catalog. Đơn cũ giữ lịch và kết quả. Hạng mục mới chỉ có hiệu lực sau khi khách đồng ý và trả đủ. | [Đợt cuối](16_FINAL_FIXES.md) | Bổ sung ngoài catalog và nghiệm thu qua nguồn thanh toán trực tiếp. | Có phần chạy được | Chưa nghiệm thu thực tế |
| X-34 | Quy trình điều chỉnh | **PARTIAL** | API báo giá, kiểm khả dụng và giữ tạm cho bản đề xuất. Sau check-in, hộ có thể thêm dịch vụ từ catalog. Khách xem giá cũ, giá mới và chênh lệch rồi đồng ý hoặc từ chối. Chỉ sau khi trả đủ mới áp hạng mục vào đơn đang phục vụ và quyết toán, giữ nguyên check-in, hạng mục cũ, kết quả đã ghi và lịch sử. | [Đợt cuối, FIN-03](16_FINAL_FIXES.md) | Phụ phí ngoài catalog và nghiệm thu qua kênh thanh toán trực tiếp. | Có phần chạy được | Chưa nghiệm thu thực tế |
| X-35 | Ví dụ điều chỉnh | **PARTIAL** | Có ca kiểm giá 400.000 → 500.000 → 450.000, phân bổ chênh lệch và bảo toàn lịch cũ khi hết hạn. | [Giai đoạn 04–05](13_STAGE_04_05.md) | Ví dụ có voucher, điều chỉnh phí, trách nhiệm và thực chi. | Có phần chạy được | Chưa nghiệm thu thực tế |

## XI. TRANH CHẤP VÀ BẰNG CHỨNG

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| XI-36 | Tiếp nhận tranh chấp | **PARTIAL** | Dùng complaints, có phía phản hồi, phạm vi hạng mục, chứng cứ và kết quả theo đơn. | [Giai đoạn 04–05](13_STAGE_04_05.md) | Quản lý trao đổi nhiều lượt, đính kèm tài liệu và lịch làm việc. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XI-37 | Khóa giao dịch | **PARTIAL** | Chuyển khoản liên quan sang DISPUTED dưới cùng transaction, trả về đúng nguồn khi mở khóa. | [Giai đoạn 04–05](13_STAGE_04_05.md) | Khóa các lệnh chi đang được xử lý khi có cổng chuyển tiền. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XI-38 | Xử lý tranh chấp | **PARTIAL** | Admin giải quyết căn cứ, bảo toàn quyền lợi hộ khi nền tảng chịu hoàn và ghi thiếu nguồn dự phòng. | [Giai đoạn 07](15_STAGE_07.md) | Phân quyền độc lập theo nhóm hỗ trợ và kế toán. | Có phần chạy được | Chưa nghiệm thu thực tế |

## XII. QUYẾT TOÁN ĐƠN

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| XII-39 | Nguyên tắc quyết toán | **MOCK** | Quyết toán có phiên bản, chốt giá trị đủ căn cứ, phí và quyền hưởng trên sổ Mock. | [Giai đoạn 06](14_STAGE_06.md) | Đối soát nguồn đã xác thực và quy tắc voucher. | Đạt luồng Mock | Chỉ môi trường thử |
| XII-40 | Công thức phí giao dịch | **MOCK** | Phí dùng phiên bản trên đơn. Hủy và No-show có bồi hoàn miễn phí giao dịch. | [Giai đoạn 06](14_STAGE_06.md) | Tích hợp chứng từ, thuế và biểu phí thực tế. | Đạt luồng Mock | Chỉ môi trường thử |
| XII-41 | Ví dụ quyết toán | **MOCK** | Có đối chứng số phí, quyền hưởng và khoản hoàn. | [Giai đoạn 06](14_STAGE_06.md) | Thử với tiền vào và tiền ra đã xác thực. | Đạt luồng Mock | Chỉ môi trường thử |

## XIII. GIẢI NGÂN CHO HỘ DÂN

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| XIII-42 | Điều kiện giải ngân | **MOCK** | Kiểm quyết toán, sổ khả dụng, tranh chấp, nguồn và tài khoản xác minh. | [Giai đoạn 06](14_STAGE_06.md) | Kiểm duyệt và xác thực ngân hàng trước vận hành. | Đạt luồng Mock | Chỉ môi trường thử |
| XIII-43 | Giải ngân bán tự động | **MOCK** | Tạo lệnh, nhận xử lý và đối soát kết quả riêng. Scheduler Mock có thể gom lệnh đủ điều kiện một lần mỗi ngày. | [Giai đoạn 07](15_STAGE_07.md) | Thử cổng chi và đối soát ngân hàng. | Đạt luồng Mock | Chỉ môi trường thử |
| XIII-44 | Giải ngân tổng hợp | **MOCK** | Gom nhiều đơn đủ điều kiện của cùng hộ, có dòng riêng, kiểm tranh chấp và chống dành trùng. Scheduler Mock có thể lập lệnh khi bật cấu hình. Nhận xử lý, ghi kết quả mô phỏng và đối soát là các bước riêng. Bảng kê hộ lọc ngày và trạng thái qua nhiều trang. | [Đợt cuối, FIN-04](16_FINAL_FIXES.md) · [Hướng dẫn Mock](FINANCE_DEMO_GUIDE.md) | Kết nối chi ngân hàng, lịch nghỉ lễ và đối chiếu sao kê thực tế. | Đạt luồng Mock | Chỉ môi trường thử |
| XIII-45 | Thời hạn thực hiện | **PARTIAL** | Hạn chi theo cấu hình phiên bản và bỏ cuối tuần. Hàng đợi có bộ lọc quá hạn. | [Giai đoạn 07](15_STAGE_07.md) | Lịch ngày lễ và thực hiện cam kết SLA. | Có phần chạy được | Chưa nghiệm thu thực tế |

## XIV. HOÀN TIỀN SAU GIẢI NGÂN

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| XIV-46 | Xử lý sau khi tiền đã chuyển | **MOCK** | Quyết toán điều chỉnh khi đã chi, giảm phí và ghi công nợ theo nguồn thiếu. | [Giai đoạn 06](14_STAGE_06.md) | Điều chỉnh trách nhiệm riêng của nền tảng và xác minh tiền ra thật. | Đạt luồng Mock | Chỉ môi trường thử |
| XIV-47 | Ví dụ tính lại quyết toán | **MOCK** | Đối chứng khoản hoàn 500.000 đ, giảm phí 15.000 đ, công nợ 485.000 đ. | [Giai đoạn 06](14_STAGE_06.md) | Kiểm trên nguồn ngân hàng và số liệu chi thực tế. | Đạt luồng Mock | Chỉ môi trường thử |
| XIV-48 | Phương thức thu hồi | **MOCK** | Thu từng phần bằng Payment Claim. Hộ đồng ý, từ chối, báo sai lệch hoặc thu hồi chấp thuận còn hiệu lực trước bù trừ. | [Đợt cuối](16_FINAL_FIXES.md) | Đối chiếu tiền thu trên ngân hàng và SLA xử lý sai lệch. | Đạt luồng Mock | Chỉ môi trường thử |

## XV. CÔNG NỢ VÀ QUẢN LÝ NGUỒN TIỀN

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| XV-49 | Các loại công nợ | **PARTIAL** | Có công nợ hoàn sau giải ngân, thu hồi theo mã, bù trừ có đồng ý và ứng vốn Mock. | [Giai đoạn 06](14_STAGE_06.md) | Các loại công nợ khác, tuổi nợ và đối soát tiền thật. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XV-50 | Nguồn tiền dự phòng | **MOCK** | Dự phòng của Nếp tách khỏi tiền booking. Có ứng hoàn, thu hồi, nghĩa vụ do Nếp chịu và cảnh báo số thiếu. | [Giai đoạn 07](15_STAGE_07.md) | Ký quỹ và xác nhận số dư thực tế. | Đạt luồng Mock | Chỉ môi trường thử |

## XVI. KHUYẾN MÃI VÀ VOUCHER

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| XVI-51 | Phân loại | **MOCK** | Mã cố định hoặc phần trăm, một mã theo hộ, có snapshot, trần, hạn, lượt, ngân sách và hai nguồn tài trợ. | [Giai đoạn 07](15_STAGE_07.md) | Đồng tài trợ và quy tắc thu hồi trợ giá đã quyết toán. | Đạt luồng Mock | Chỉ môi trường thử |
| XVI-52 | Ví dụ tính phí | **MOCK** | MySQL xác nhận 27.000/873.000 ₫ khi hộ tài trợ và 30.000/970.000 ₫ khi Nếp tài trợ với cùng khoản khách trả 900.000 ₫. | [Giai đoạn 07](15_STAGE_07.md) | Kiểm định khi chạy qua ngân hàng và mẫu chứng từ chính thức. | Đạt luồng Mock | Chỉ môi trường thử |

## XVII. SỔ GIAO DỊCH VÀ ĐỐI SOÁT

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| XVII-53 | Financial Ledger | **PARTIAL** | Ledger duy nhất, dự phòng và tài khoản dành voucher riêng. Báo cáo loại trừ các chuyển nội bộ khỏi thực thu. | [Giai đoạn 07](15_STAGE_07.md) | Đối chiếu độc lập với sao kê ngân hàng. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XVII-54 | Đối soát | **PARTIAL** | Admin xem UNKNOWN/MISMATCH/BLOCKED, xem khoản dành và lịch sử, ghi kết quả xác minh Mock. | [Giai đoạn 07](15_STAGE_07.md) | Đối soát trực tiếp SePay và chi ngân hàng; quét giao dịch bị bỏ sót theo lịch. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XVII-55 | Trạng thái lệnh chi | **MOCK** | Trạng thái Mock tách căn cứ gửi/đối soát. Lệnh chưa rõ giữ nguồn và không tự chuyển lại. | [Giai đoạn 07](15_STAGE_07.md) | Xác minh sai lệch qua nguồn bên ngoài. | Đạt luồng Mock | Chỉ môi trường thử |

## XVIII. GIAO DIỆN PHÍA KHÁCH DU LỊCH

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| XVIII-56 | Vị trí hiển thị | **PARTIAL** | Chuyến đi và chi tiết hiển thị trạng thái, số tiền, thời hạn. Activity Center ưu tiên nghĩa vụ cần khách xử lý, gồm xác minh người nhận hoàn. | [Đợt cuối](16_FINAL_FIXES.md) | Chứng từ ngân hàng và kiểm thử thiết bị. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XVIII-57 | Nội dung cần hiển thị | **PARTIAL** | Thẻ hiển thị đã trả, cần trả và hạn. Chi tiết có mã sao chép, tiến trình hoàn và cảnh báo chưa có xác nhận. | [Giai đoạn 07](15_STAGE_07.md) | VietQR an toàn và tài liệu tài chính qua nguồn thật. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XVIII-58 | Hành động theo tiến trình | **PARTIAL** | Chi tiết đơn có mã đến, thao tác báo trễ, xác nhận, phản ánh và quyền lợi dự kiến. | [Giai đoạn 04–05](13_STAGE_04_05.md) | QR, tiến độ lệnh hoàn thực và thông báo theo kỳ. | Có phần chạy được | Chưa nghiệm thu thực tế |

## XIX. GIAO DIỆN PHÍA HỘ DÂN

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| XIX-59 | Phân bổ chức năng | **PARTIAL** | Hộ thao tác xác thực, ghi kết quả, báo vắng và phản hồi tranh chấp từ chi tiết đơn. | [Giai đoạn 04–05](13_STAGE_04_05.md) | Tổng hợp công việc theo lịch/từng hạng mục trong trang Tổng quan. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XIX-60 | Trung tâm tài chính hộ dân | **PARTIAL** | Báo cáo qua Nếp, sổ trực tiếp và tổng hợp tách doanh thu, chi phí, thực nhận và công nợ. Lệnh giải ngân có bộ lọc trên toàn bộ lịch sử và bảng kê theo đơn. | [Đợt cuối](16_FINAL_FIXES.md) | Kiểm tra số thực nhận từ ngân hàng. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XIX-61 | Quản lý hợp tác | **PARTIAL** | Màn Hợp tác và gia hạn trong Quản lý có điều khoản, tài khoản nhận và các kỳ phí. | [Giai đoạn 02–03](12_STAGE_02_03.md) | Tích hợp xác minh ngân hàng và chạy thử SePay trực tiếp. | Có phần chạy được | Chưa nghiệm thu thực tế |

## XX. GIAO DIỆN ADMIN

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| XX-62 | Tài chính và đối soát | **PARTIAL** | Admin có hàng đợi tiền vào và tiền ra, lọc theo loại/trạng thái/quá hạn, xác minh kết quả và lịch sử. | [Giai đoạn 07](15_STAGE_07.md) | Sao kê ngân hàng và các liên kết lọc sâu còn thiếu. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XX-63 | Hợp tác và chính sách | **PARTIAL** | Quản lý phiên bản phí, điều khoản và chính sách phục vụ, hủy, hạn hoàn và giải ngân; không sửa hồi tố. | [Giai đoạn 07](15_STAGE_07.md) | Điều khoản vận hành được ký duyệt và xác minh chứng từ thực. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XX-64 | Dashboard tài chính | **PARTIAL** | Dashboard và từng nhóm tài chính có trang riêng. GMV tách khỏi doanh thu thuần, thực thu và nghĩa vụ. Biểu đồ lợi nhuận có trục 0 và có liên kết từ chỉ tiêu lên hàng đợi. | [Đợt cuối](16_FINAL_FIXES.md) | Liên kết sâu đủ bộ lọc cho từng chỉ tiêu và số dữ liệu tài chính thực. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XX-65 | Ghi nhận doanh thu định kỳ | **PARTIAL** | Phân bổ từng tháng đã kết thúc, chạy lại không ghi trùng. Khoản chuyển thừa nằm ngoài doanh thu. | [Giai đoạn 02–03](12_STAGE_02_03.md) | Nghiệm thu với SePay Test Mode và quy tắc điều chỉnh kỳ. | Có phần chạy được | Chưa nghiệm thu thực tế |

## XXI. KIỂM SOÁT QUYỀN HẠN VÀ RỦI RO

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| XXI-66 | Phân quyền | **PARTIAL** | JWT, kiểm quyền và quyền sở hữu tại router/service; Admin-only giả lập và audit. | [AUTH](../../backend/src/auth/transaction.js), [BK](../../backend/src/bookings/service.js), [TEST](07_TEST_RESULTS.md) | Quyền kế toán/duyệt lệnh riêng và kiểm soát độc lập khi vận hành. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XXI-67 | Bảo vệ lệnh chuyển tiền | **MOCK** | Tách riêng khoản dành với nghĩa vụ. Lệnh tổng hợp có thể bỏ phần vướng tranh chấp trước khi chi và bảo toàn lịch sử. | [Giai đoạn 07](15_STAGE_07.md) | Áp dụng trên kênh tiền ra đã xác thực. | Đạt luồng Mock | Chỉ môi trường thử |
| XXI-68 | Kiểm soát gian lận | **PARTIAL** | Có idempotency, tiền demo thiếu/thừa/muộn, quyền và log. | [DP](../../backend/src/bookings/demo-payment.js), [AUTH](../../backend/src/auth/transaction.js), [TEST](07_TEST_RESULTS.md) | Xác minh webhook, phát hiện giao dịch đáng ngờ và bộ quy tắc fraud. | Có phần chạy được | Chưa nghiệm thu thực tế |

## XXII. KIẾN TRÚC BACKEND VÀ DỮ LIỆU

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| XXII-69 | Nhóm module đề xuất | **PARTIAL** | Có booking, cancellation, demo payment, complaints/requests theo module Express. | [AR](../../backend/FINANCE.md), [API](04_API_INVENTORY.md) | Các service đồng bộ thanh toán thật, settlement, subscription, payout, debt và reconciliation. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XXII-70 | Thực thể dữ liệu cần rà soát | **PARTIAL** | 015 ghi chi phí và sự kiện bất biến. 016 ghi chương trình/đơn áp voucher và phân nguồn trên Ledger. | [Giai đoạn 07](15_STAGE_07.md) | Bổ sung dữ liệu sao kê và chứng từ thực. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XXII-71 | Quản lý trạng thái độc lập | **PARTIAL** | API tách phục vụ, thanh toán, quyết toán, tranh chấp, hoàn và giải ngân. Đơn đã hoàn có thể chờ chốt sổ mà không phát sinh lại quyền hoàn. | [Đợt cuối](16_FINAL_FIXES.md) | Đối soát trực tiếp và chính sách khắc phục sai lệch. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XXII-72 | Tác vụ định kỳ | **PARTIAL** | Nhắc thanh toán phần còn lại trong 2 giờ trước hạn, đóng đơn chưa phục vụ và ghi quyền hoàn theo căn cứ riêng. Có gom lệnh Mock theo cấu hình, xử lý lệnh quá hạn và phân bổ phí kỳ. | [Đợt cuối](16_FINAL_FIXES.md) | Nhắc gia hạn, tranh chấp và lịch lễ đầy đủ. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XXII-73 | Quy tắc dữ liệu tài chính | **PARTIAL** | Khóa theo sổ và theo chương trình. Khách chỉ được hoàn phần tài trợ bằng tiền thực trả. Chi phí dùng kỳ phát sinh và Ledger. | [Giai đoạn 07](15_STAGE_07.md) | Chứng minh số dư ngân hàng, kiểm soát quyền thao tác và soát xét kế toán. | Có phần chạy được | Chưa nghiệm thu thực tế |

## XXIII. CHỨNG TỪ VÀ BÁO CÁO

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| XXIII-74 | Chứng từ nghiệp vụ | **PARTIAL** | Tiếng Việt và CSV. Quyền được hoàn, tiền đã hoàn, mốc phát sinh căn cứ, ghi nghĩa vụ và đối soát dùng trường riêng. | [Đợt cuối](16_FINAL_FIXES.md) | PDF, hóa đơn điện tử và sao kê ngân hàng. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XXIII-75 | Báo cáo | **PARTIAL** | Tách nguồn theo thời gian Việt Nam. Các danh sách phân trang hỗ trợ xuất trang đang xem và toàn bộ theo bộ lọc. | [Đợt cuối](16_FINAL_FIXES.md) | Phân tích chuỗi thời gian nâng cao và đối soát thực. | Có phần chạy được | Chưa nghiệm thu thực tế |

## XXIV. KIỂM THỬ VÀ NGHIỆM THU

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| XXIV-76 | Kiểm thử thanh toán | **MOCK** | Chạy HTTP + MySQL với dữ liệu nhà cung cấp fixture, nhiều đợt trả, dư/thiếu, sai mã, đến muộn, qua hủy và đối soát. | [Giai đoạn 02–03](12_STAGE_02_03.md) | Webhook và API SePay Test Mode trực tiếp. | Đạt luồng Mock | Chỉ môi trường thử |
| XXIV-77 | Kiểm thử hoàn thành và tranh chấp | **PARTIAL** | Có MySQL kiểm xác thực, hai bên xác nhận, 72 giờ, No-show, tranh chấp, ảnh riêng tư và mở khóa. | [Giai đoạn 04–05](13_STAGE_04_05.md) | Các ca đa hạng mục, đồng thời và kiểm chứng nhà cung cấp cần duy trì khi mở luồng mới. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XXIV-78 | Kiểm thử tài chính | **PARTIAL** | MySQL kiểm các tình huống Phase 06 và thêm thiếu nguồn nền tảng, khóa mã ưu đãi, hạn phần còn lại, doanh thu và chi phí. | [Giai đoạn 07](15_STAGE_07.md) | Kiểm tiền thật và thử trực tiếp dịch vụ ngân hàng. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XXIV-79 | Kiểm thử hợp tác và doanh thu | **MOCK** | Kiểm trên MySQL các kỳ 1/12 tháng, gia hạn sớm/muộn, ngày nhuận, trả lặp, điều khoản cũ và doanh thu. | [Giai đoạn 02–03](12_STAGE_02_03.md) | Kiểm chứng khoản phí trong tài khoản Sandbox và vận hành chính sách dừng/gia hạn. | Đạt luồng Mock | Chỉ môi trường thử |
| XXIV-80 | Kiểm thử trải nghiệm | **MOCK** | Kiểm Chrome theo ba vai với cùng bộ dữ liệu, Activity Center, phụ phí sau check-in và các lựa chọn xuất CSV. Ca MySQL kiểm chấp thuận, từ chối và chờ đủ tiền. Hai APK debug build và xác minh chữ ký thành công. | [Minh chứng đợt cuối](16_FINAL_FIXES.md) · [Thử APK qua LAN](ANDROID_LAN_TEST_GUIDE.md) | Cài và kiểm luồng trên Android thật hoặc giả lập, iOS. Trạng thái chạy trên thiết bị là `NOT RUN`. | Đạt luồng Mock trên Web | Chỉ môi trường thử |

## XXV. PHẠM VI VÀ THỨ TỰ TRIỂN KHAI

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| XXV-81 | Giai đoạn 1 — Nghiệp vụ cốt lõi | **PARTIAL** | Đã củng cố nền tảng và thêm lõi sổ tài chính cùng chính sách, dành tiền trên demo. | [Giai đoạn 00–01](11_STAGE_00_01.md) | Các nghiệp vụ cốt lõi của vòng đời thu qua nhà cung cấp và chi. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XXV-82 | Giai đoạn 2 — Hoàn thiện vận hành | **PARTIAL** | Có điều chỉnh trước phục vụ, bổ sung dịch vụ sau check-in, lệnh nhóm, hoàn sau giải ngân, voucher, báo cáo và sổ chi phí. | [Đợt cuối](16_FINAL_FIXES.md) | Quản trị ngân hàng và nghiệm thu tiền thật. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XXV-83 | Giai đoạn 3 — Mở rộng | **NOT IMPLEMENTED** | Không có API chi hộ/hóa đơn điện tử hay antifraud nâng cao. | [AR](../../backend/FINANCE.md), [API](04_API_INVENTORY.md) | Các hạng mục mở rộng toàn bộ. | Ngoài phạm vi | Chưa triển khai |

## XXVI. AN TOÀN TRIỂN KHAI VÀ YÊU CẦU BÀN GIAO

| Mã yêu cầu | Nội dung | Trạng thái | Kết quả thực hiện | Minh chứng | Nội dung còn thiếu | Phạm vi demo | Sẵn sàng vận hành thực tế |
|---|---|---|---|---|---|---|---|
| XXVI-84 | Phân biệt demo và vận hành thực tế | **PARTIAL** | Tách nguồn theo schema thử và khóa Test Mode. Server chính không gắn API phát sinh mock. | [Giai đoạn 02–03](12_STAGE_02_03.md) | Nghiệm thu SePay, thiết kế VietQR và đánh giá riêng trước Live. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XXVI-85 | Yêu cầu trước khi sửa mã nguồn | **PARTIAL** | Migration 016 kiểm cấu trúc sạch, chạy lại và nâng cấp có dữ liệu lịch sử trong bộ hồi quy. | [Giai đoạn 07](15_STAGE_07.md) | Thử trên bản sao chụp dữ liệu thật khi được phê duyệt. | Có phần chạy được | Chưa nghiệm thu thực tế |
| XXVI-86 | Kết quả bàn giao | **PARTIAL** | Hồ sơ gồm kết quả, ERD, migration, Swagger, quy trình demo, JSON và ma trận đối chiếu. | [Giai đoạn 07](15_STAGE_07.md) | Các giới hạn vận hành và ca chưa chạy ghi riêng trong hồ sơ. | Có phần chạy được | Chưa nghiệm thu thực tế |

## XXVII. NGUYÊN TẮC NGHIỆM THU CUỐI CÙNG


| Tiêu chí nghiệm thu cuối | Bằng chứng và kết luận |
|---|---|
| Xác định nguồn và nghĩa vụ tiền | **PARTIAL**, Ledger đối ứng tách nguồn, quyền hoàn, phải trả hộ, khoản đã dành và tiền thực chi Mock. Sổ thu chi trực tiếp của hộ được báo cáo riêng. Cần đối chiếu ngân hàng thực tế. |
| Số khách hoàn, hộ hưởng, phí nền tảng | **MOCK**, quyết toán có phiên bản. Đối chứng gồm hoàn trước quyết toán và hai lần hoàn sau giải ngân. CSV phân biệt quyền được hoàn và giao dịch đã hoàn. |
| Chống ghi trùng, bảo toàn lịch sử | **PARTIAL**, kiểm khóa đồng thời, replay, chống ghi trùng quyết toán và chi Mock. Có dấu vết điều chỉnh và hoàn nhiều lần. Cần kiểm thêm với kênh chi ngân hàng. |
| Đủ căn cứ và đúng nguồn cho giải ngân | **MOCK**, kiểm quyết toán, số dư, tranh chấp và tài khoản xác minh. Gom lệnh theo cấu hình và đối soát Mock đã kiểm. Cần quy trình phê duyệt và nguồn bằng chứng độc lập khi chi thực tế. |
| Tách GMV và doanh thu | **PARTIAL**, dashboard và CSV tách tổng giá trị đơn tạo trong kỳ, dịch vụ đủ điều kiện, doanh thu ghi nhận, dòng tiền và số dư theo nguồn. |
| Giảm thao tác nhập và tính thủ công | **PARTIAL**, API tính giá phụ phí, tạo nghĩa vụ phí kỳ, phân bổ từ giao dịch Mock và tính số liệu báo cáo từ sổ. Vận hành chi và đối soát live còn chờ. |
| Đồng bộ ba ứng dụng | **MOCK**, đối chiếu danh sách và chi tiết ba vai trên cùng đơn `DC-000005`, phân biệt hoàn và chốt sổ ở `DC-000006`. Đã kiểm Web. Android chạy trên thiết bị và iOS là `NOT RUN`. |
| Căn cứ và đối soát cho hoàn, điều chỉnh, chi | **PARTIAL**, quyết toán, công nợ, bù trừ và đối soát có dấu vết Mock. Chứng từ ghi riêng mốc căn cứ, ghi nghĩa vụ, ghi giao dịch và đối soát. SePay Test Mode trực tiếp, sao kê và chứng từ ngân hàng còn chờ. |

[Quay lại tổng hợp](FINANCE_REVIEW_SUMMARY.md)
