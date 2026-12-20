# Nếp. · Nghiệm thu dữ liệu Task 2

**Kết quả PARTIAL.** Bộ dữ liệu chuẩn có thể dùng để trình diễn các luồng được mô tả trong kịch bản. Ảnh, bốn banner và một phần hành trình trên UI còn thiếu minh chứng hoặc điều kiện.

Phiên kiểm tra dùng `nep-t2-design-v1`, ngày D **16/12/2026** theo giờ Việt Nam, ứng dụng ở commit `027b7731e865b58c7c82e59c49cc62bcb59501a4` và MySQL 8.4.11 test với thanh toán Mock. Số liệu chuẩn được đọc lại từ schema `ctp_test_28160_f2e9997ab209bffe`. Hai nhánh nghiệp vụ dùng schema tạm riêng và đã dọn sau khi thu minh chứng. Schema NepQuality cũ dùng riêng cho kiểm tra danh mục.

| Mã | Kết quả | Phạm vi đã xác minh và việc còn lại |
|---|---|---|
| T2-F01 | PARTIAL | 285 dòng kiểm kê gồm 1 ảnh banner công bố, 2 ảnh chỉ dùng biên tập và 282 vị trí BLOCKED. H01/H05 cần cung cấp bộ ảnh có quyền sử dụng của đúng nơi và hoạt động. [Danh sách ảnh](final-media-register.csv) · [Nguồn và ưu tiên](CONTENT_AND_MEDIA_SOURCES.md) |
| T2-F02 | PARTIAL | BN01, ID 1, hiển thị trên Flutter, có ảnh HTTPS và đích Điểm phục vụ. API xác minh thời gian, thứ tự và trạng thái. BN02–BN05 chưa tạo vì thiếu ảnh phù hợp được cấp phép và URL HTTPS. [API](validation-banners.json) · [Ảnh Flutter](final-customer-banner.png) |
| T2-F03 | PASS API, kiểm tra UI có giới hạn | Đọc lại cả 16 bài, đủ tiêu đề và nội dung, đối chiếu body với bản đã chuẩn bị và nguồn văn hóa. Có 14 bài công khai, AR13 chờ duyệt, AR16 bản nháp. Flutter kiểm tra một bài đại diện AR12. [Đối chiếu](validation-final-reconcile.json) · [Nguồn](CONTENT_AND_MEDIA_SOURCES.md) |
| T2-F04 | PASS API | 9 danh mục N2 trong schema chuẩn. 4 bản NepQuality và 3 probe tái phân loại qua chủ hộ gửi revision và Admin duyệt trong schema thử cũ. Dấu băm offer, khung, giá theo slot và snapshot hạng mục đơn khớp trước/sau. [Minh chứng](validation-legacy-reclassification.json) |
| T2-F05 | PARTIAL | 114/240 khung trong schema chuẩn. Trong 126 khung còn thiếu, 114 đã qua giờ bắt đầu, 8 thuộc H10 hết hạn và 4 đang thiếu điều kiện duyệt/mở bán. Không có khung đủ điều kiện bổ sung tại lượt đối chiếu. [Bảng từng khung](final-slot-register.csv) |
| T2-F06 | PARTIAL; PASS theo nhánh cho các ca ưu tiên | 37/60 mã có booking trong schema chuẩn, 23 mã chưa hiện diện. 6 mã được chứng minh riêng theo nhánh BKD022, BKD031–033, BKD045 và BKD050. BKD031–033 dùng giờ thử đã dịch sang cửa sổ có hiệu lực. Các mã còn lại có nguyên nhân riêng trong bảng và chưa được nghiệm thu theo đúng thiết kế. [Bảng từng đơn](final-booking-register.csv) · [Nhánh gốc](validation-proof-branch.json) · [Nhánh bổ sung](validation-final-proof.json) |
| T2-F07 | PASS API và theo nhánh | Chuẩn giữ H09 sắp hết hạn, H10 hết hạn, H11 chờ duyệt và H12 chưa mở bán. Điểm thứ 18 H11-P01 ở trường đề xuất của hồ sơ; nhánh J05 chứng minh điểm sinh ra sau duyệt. [Snapshot chuẩn](validation-final-reconcile.json) · [J05](validation-proof-branch.json) |
| T2-F08 | PARTIAL | Có kiểm tra React Admin và hai Flutter phát triển, tách kênh UI, API và nhánh. Các tương tác chưa chứng minh trên màn hình được ghi riêng. [10 hành trình](CROSS_ROLE_RESULTS.md) · [Kết quả trình duyệt](validation-final-ui.json) |
| T2-F09 | Có kịch bản tái hiện | Bản demo ba vai có tài khoản thử, ID theo CSV, điểm vào, bước và kết quả dự kiến. Thao tác có ghi và trường hợp đồng hồ lịch sử chạy trong schema tạm. [Kịch bản](DEMO_RUNBOOK.md) |
| T2-F10 | PASS cho chạy lại có checkpoint | Xác minh 411 ánh xạ, không còn thao tác chưa xác định kết quả, 0 lượt ghi catalog, lịch, đơn khi kiểm tra lại. Chạy banner lần hai dùng lại ID 1 và gửi 0 POST. [Đối chiếu](validation-final-reconcile.json) · [Hướng dẫn](SEED_AND_RESTORE_GUIDE.md) |

## Đối chiếu nghiệp vụ ưu tiên

- BKD031 đọc đúng ghi chú dị ứng đậu phộng trong dữ liệu đơn giữa các vai. Khách xem và chấp thuận khoản bổ sung 98.000 đồng rồi đóng Mock, sau đó đơn có hạng mục mới. BKD032 từ chối, kiểm lại khả dụng sau khi bỏ phần giữ. BKD033 vẫn chờ khách ở trạng thái SENT. [JSON đối chứng](validation-final-proof.json)
- BKD045 giữ đúng hạng mục và ngày thiết kế. Khách khiếu nại, hộ trả lời, Admin quyết định RESTORE. BKD050 đối chiếu doanh thu dịch vụ 428.000 đồng, phí 12.840 đồng, giải ngân 415.160 đồng và dấu băm chứng từ CSV cả ba vai. [JSON đối chứng](validation-final-proof.json)
- BKD022/RV01 xác nhận hoàn thành, khách đánh giá, hộ trả lời và Admin duyệt từng nội dung. Nhánh này còn chứng minh khách đến, hết hạn giữ chỗ và phục vụ một phần. [JSON đối chứng](validation-proof-branch.json)

[Số liệu thiết kế và thực tế](DATA_INVENTORY_ACTUAL.md) · [Hạn chế, ảnh hưởng và phương án tiếp tục](KNOWN_LIMITATIONS.md) · [Manifest SHA-256](manifest.json)

## Chốt môi trường

So sánh Git trước/sau cho thấy HEAD, refs nhánh/tag/remote, phần staged, phần diff và danh sách thay đổi sẵn có ngoài thư mục bàn giao khớp. Worktree ứng dụng ở mốc chốt sạch. Hai Flutter Web chạy bằng máy chủ phát triển, đã dừng và dọn khoảng 152,5 MB file phát sinh. API Mock cổng 5098 và React Admin cổng 5173 còn chạy tại lần kiểm tra cuối. Các lệnh mở lại hai Flutter có trong hướng dẫn. [Chạy lại môi trường](SEED_AND_RESTORE_GUIDE.md)
