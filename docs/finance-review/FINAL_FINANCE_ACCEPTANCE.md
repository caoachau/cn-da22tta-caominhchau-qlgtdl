# Nghiệm thu tài chính Nếp. trong phạm vi demo

Giai đoạn 07 · 14/12/2026 · MySQL 8.4.11 · schema 016 · Provider Mock. Phạm vi nghiệm thu là nguồn tiền và bản ghi thử, với tài khoản và giao dịch tổng hợp trong cơ sở dữ liệu cô lập.

| Tiêu chí | Bằng chứng hoặc giới hạn |
|---|---|
| Vòng thu và chi | Receipt, Ledger, lệnh, khoản dành và kết quả đối soát Mock được kiểm tại MySQL. Ảnh ba vai và chứng từ chỉ ghi kết quả thực thi mô phỏng. |
| Tranh chấp và công nợ | Kiểm khóa lệnh, giải ngân theo nhóm, hoàn sau chi, thu hồi từng phần và bù trừ trong suite Booking. Trách nhiệm nền tảng tách khỏi nợ hộ và chuyển vào hạn mức dự phòng riêng. |
| Báo cáo | Số dư, Cash Flow, doanh thu và chi phí có nguồn từ Ledger và dữ liệu hợp tác. Bộ số chuẩn kiểm chung thuật toán API/CSV. Kiểm thử HTTP và MySQL đối chiếu một giao dịch thật của môi trường Mock. |
| Voucher | Hai cách tài trợ, hết lượt đồng thời, thanh toán, quyền hưởng, hoàn theo phần thực tế đã trả được đối chiếu trong MySQL. |
| Trải nghiệm | Giao diện khách, hộ, Admin dùng chung mã đơn và API phân quyền. Phần phụ phí phát sinh sau khi đã xác thực bắt đầu phục vụ và một số nhắc việc còn thiếu. |
| Ranh giới môi trường | Migration và dữ liệu thử chạy trong MySQL Docker localhost. SePay trực tiếp, ngân hàng và production nằm ngoài kết quả này. |

Phạm vi đạt theo từng ca được ghi trong [ma trận kiểm thử](FINAL_FINANCE_TEST_MATRIX.md). Các phần còn thiếu và lựa chọn nghiệp vụ nằm trong [điều kiện vận hành thực tế](FINANCE_PRODUCTION_GAPS.md). Quyết định mở tiền thật cần nghiệm thu riêng. Mốc này kết thúc Giai đoạn 07.
