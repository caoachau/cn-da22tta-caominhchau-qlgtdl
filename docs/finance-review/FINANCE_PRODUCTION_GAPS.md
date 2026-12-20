# Điều kiện còn thiếu trước khi vận hành tài chính Nếp.

| Hạng mục | Trạng thái và tác động |
|---|---|
| SePay Test Mode trực tiếp | `NOT RUN`. Chưa có thông tin tài khoản thử được cấp cho workspace. Mock và test HTTP adapter chỉ kiểm hành vi của ứng dụng. VietQR nhận tiền chỉ đưa vào khi xác nhận an toàn của định danh thử. |
| Đối soát và chi ngân hàng | Lệnh chi, chứng từ và xác minh kết quả chạy qua kho Mock đã khóa. Chi thật cần nguồn bằng chứng độc lập, phê duyệt kép, phân quyền tài chính, xử lý khi mất kết nối và quy trình đối chiếu sao kê. |
| Cơ sở dữ liệu chính | Migration 015/016 mới kiểm ở MySQL cô lập. Số liệu lịch sử và vận hành được giữ nguyên trong phiên bàn giao. |
| Phụ phí sau khi bắt đầu phục vụ | Hộ gửi dịch vụ có khung giờ từ catalog. Sau khi khách đồng ý và trả đủ, hệ thống nối hạng mục mới vào đơn đã check-in và giữ nguyên kết quả cũ. Phụ phí ngoài catalog và thanh toán trực tiếp qua SePay vẫn chờ nghiệm thu theo phạm vi riêng. |
| Bù trừ hộ | Hộ từ chối, thu hồi trước khi áp dụng hoặc báo sai lệch trên đơn. Admin xem căn cứ quyết toán và thực hiện theo hạn mức đã chấp thuận. Tuổi nợ, quy trình tiếp nhận khiếu nại kế toán và SLA xử lý sai lệch cần chốt để vận hành. |
| Báo cáo và công việc | Ba chế độ báo cáo hộ và bộ lọc lệnh giải ngân xử lý tại MySQL, với con trỏ phân trang. Dashboard Admin có các liên kết theo nhóm nghiệp vụ. Còn thiếu lịch sử gia hạn trực quan và bộ lọc liên kết tương đương cho từng chỉ tiêu theo vùng, kỳ và loại hạng mục. |
| Lịch và nhắc việc | Deadline chi có cuối tuần, thiếu lịch lễ. Chưa có chuỗi thông báo tự động nhắc gia hạn/phản hồi tranh chấp và SLA công nợ đầy đủ. |
| Vòng đời bảo trợ | Voucher một mã cho từng hộ. Nguồn đã hỗ trợ được ghi chi phí sau quyết toán. Điều chỉnh hậu kỳ vẫn giữ bảo trợ đã chi theo công thức hiện tại. Chính sách thu hồi tài trợ cần mô hình riêng nếu nghiệp vụ yêu cầu. |
| Chứng từ | CSV phân biệt quyền được hoàn và giao dịch đã hoàn, lưu thời điểm ghi nghĩa vụ, mốc căn cứ và mốc đối soát riêng. Các danh sách tài chính có thể xuất một trang hoặc duyệt hết con trỏ theo bộ lọc. PDF, hóa đơn điện tử và báo cáo thuế còn ngoài phạm vi. |
| Thiết bị | Kết quả Web, Android và iOS được nêu riêng trong [ma trận kiểm thử](FINAL_FINANCE_TEST_MATRIX.md). Chạy Web không thay mặt cho kiểm thử thiết bị. |

Thông tin SePay cần người phụ trách chuẩn bị trong môi trường riêng gồm tài khoản Test Mode, API Token, khóa webhook và HTTPS công khai dành cho thử. Luồng xác minh gồm gửi giao dịch thử, kiểm UUID/người nhận/số tiền, phát lại, thử thiếu/thừa/sai mã, bỏ lỡ webhook và đối chiếu tiền theo Ledger. [Tài liệu tạo webhook Test Mode](https://developer.sepay.vn/en/tien-ich-khac/test-mode/tao-webhook) · [Tài liệu đối soát](https://developer.sepay.vn/vi/sepay-webhooks/doi-soat-giao-dich)

## Checklist kỹ thuật Test Mode

1. Dùng schema thử riêng. Lưu `SEPAY_SANDBOX_API_TOKEN`, `SEPAY_SANDBOX_WEBHOOK_KEY`, `SEPAY_SANDBOX_ACCOUNT_NUMBER`, `SEPAY_SANDBOX_ACCOUNT_ID` và `SEPAY_SANDBOX_BANK` trong cấu hình riêng của máy thử. Khởi động harness với `NEP_TEST_PAYMENT_PROVIDER=sepay-sandbox`.
2. Cấu hình webhook Test Mode đến `POST /api/v1/payments/sepay/sandbox/webhook` trên cổng HTTPS dành cho thử. Adapter kiểm xác thực và truy vấn giao dịch bằng UUID trước khi ghi. Đối chiếu giao dịch UUID bị thiếu từ **Tài chính → Tiền vào**.
3. Kiểm các mẫu đúng, nhiều lần, thiếu, thừa, sai mã và tiền đến sau khi hủy hoặc quá hạn. Kiểm phát lại webhook và tra cứu cùng UUID vẫn chỉ tạo một Receipt. Kiểm số đã thu và chưa phân bổ trong Ledger.
4. Bật QR thử sau khi xác nhận đường dẫn và định danh nhận dành riêng cho kiểm thử. Bản thử hiện tại hiển thị mã tham chiếu và hướng dẫn mô phỏng. Tiền ra vẫn phải qua các bước Mock để nghiệm thu bản này.
