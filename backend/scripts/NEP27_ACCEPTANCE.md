# Nếp. — Kết quả làm sạch và bổ sung dữ liệu trình diễn

**Trạng thái ngày 29/12/2026** — Đã đưa dữ liệu mới lên hệ thống chính. Chưa đủ điều kiện nghiệm thu liên vai.

## A. Nguyên nhân của dữ liệu cũ

| Thành phần | Địa chỉ đã kiểm tra | Nguồn dữ liệu |
| --- | --- | --- |
| Khách du lịch | [5005/mobile/](http://127.0.0.1:5005/mobile/) | Backend chính cổng 5000 |
| Hộ dân | [5177/](http://127.0.0.1:5177/) | Backend chính cổng 5000 |
| Admin | [5173/](http://127.0.0.1:5173/) | Backend chính cổng 5000 qua proxy `/api` |
| MySQL Local 8.4 | `127.0.0.1:3307` | `community-tourism-db` |

Bộ showcase cũ dùng schema `ctp_test_35836_d19239a629e198af` trên MySQL cổng 33307. Việc seed vào schema đó không thay đổi bản ghi công khai của database chính. API công khai cổng 5000 vẫn đọc được các mục thử trước khi dọn. Trạng thái công khai trong database giải thích kết quả quan sát được. Chưa có bằng chứng cache là nguyên nhân.

Lượt làm sạch dùng ID và tiêu đề đã đối chiếu để ẩn các dịch vụ và sản phẩm thử. Hai hồ sơ có toàn bộ ảnh công khai là ảnh kỹ thuật, game hoặc quảng cáo được ẩn sau khi kiểm tra ảnh, trạng thái đơn và tiền thực nhận. Hồ sơ, ảnh gốc và lịch sử vẫn còn. Một khung thử kéo dài 49 giờ 30 phút được lưu trữ sau khi kiểm tra không có liên kết đơn hoặc tài nguyên. Các bản nội dung cũ vẫn xem được trong lịch sử phiên bản. Hệ thống chính giữ nguyên cổng, kết nối database và cấu hình SePay.

## B. Thống kê dữ liệu

Cột **Đã giữ** tính mọi bản ghi có sẵn vẫn còn trong database, gồm cả bản đã cập nhật hoặc ẩn. Cột **Đã cập nhật** chỉ tính bản ghi cũ có thay đổi. Hàng ảnh đếm liên kết ảnh với phiên bản nội dung.

| Nhóm dữ liệu | Trước | Đã xóa | Đã giữ | Đã cập nhật | Đã thêm | Sau |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Tài khoản | 20 | 0 | 20 | 0 | 28 | 48 |
| Hộ dân | 9 | 0 | 9 | 6 | 12 | 21 |
| Điểm phục vụ | 6 | 0 | 6 | 4 | 20 | 26 |
| Phòng | 8 | 0 | 8 | 8 | 17 | 25 |
| Dịch vụ | 18 | 0 | 18 | 4 | 63 | 81 |
| Sản phẩm địa phương | 9 | 0 | 9 | 9 | 23 | 32 |
| Bài viết | 4 | 0 | 4 | 0 | 16 | 20 |
| Khung lịch | 102 | 0 | 102 | 1 | 5.951 | 6.053 |
| Phương thức bán | 18 | 0 | 18 | 2 | 66 | 84 |
| Tài nguyên phục vụ | 4 | 0 | 4 | 0 | 3 | 7 |
| Đơn đặt | 36 | 0 | 36 | 0 | 4 | 40 |
| Giao dịch thực nhận | 2 | 0 | 2 | 0 | 0 | 2 |
| Liên kết ảnh | 193 | 0 | 193 | 0 | 258 | 451 |
| Yêu cầu lịch riêng | 13 | 0 | 13 | 0 | 1 | 14 |
| Hội thoại | 17 | 0 | 17 | 0 | 1 | 18 |
| Tin nhắn | 32 | 0 | 32 | 0 | 2 | 34 |
| Banner | 2 | 0 | 2 | 0 | 0 | 2 |

Qua API công khai có **15 hộ, 23 điểm phục vụ, 25 phòng, 71 dịch vụ, 30 đặc sản, 18 bài viết và 2 banner**. Có 16 tài khoản khách và 12 tài khoản hộ được tạo riêng cho trình diễn. Dữ liệu mới có giá theo người, theo món, theo nhóm, theo đêm và theo giờ hoặc số lượng thuê tùy loại dịch vụ. Một số mục tiêu số lượng tham khảo, như 25 điểm công khai, chưa đạt.

Đã tải thành công 164/164 ảnh bìa công khai qua HTTP. Tám liên kết ảnh món có nguồn đã được kiểm tra riêng. Mô tả ghi rõ tính chất minh họa. Nguồn, tác giả, giấy phép và mã băm của ảnh mới lưu trong [media-attribution.json](../../.cache/data-refresh-nep27/media-attribution.json). Kiểm tra 215 ràng buộc khóa ngoại trên database chính, không phát hiện bản ghi mồ côi. [Kết quả kiểm tra ảnh](../../.cache/data-refresh-nep27/public-media-check.json) · [Kết quả kiểm tra khóa ngoại](../../.cache/data-refresh-nep27/integrity.json)

## C. Bảo toàn giao dịch thật

Phát hiện **2 giao dịch SePay đã đối soát, tổng 4.000 đồng**. Bảo toàn 2/2. Mã băm toàn bộ dòng trước và sau trùng khớp ở 12 bảng thanh toán, sổ, quyết toán và lệnh chi. Phép so sánh bao gồm mã giao dịch, khoản tiền, thời gian và các khóa liên kết. Hai giao dịch có thể vẫn tham chiếu nội dung đã được ẩn hoặc chuẩn hóa. Dịch vụ thử `sdfsdf` còn liên kết giao dịch nên được giữ trong database và ẩn khỏi khách mới. [Kết quả đối chiếu](../../.cache/data-refresh-nep27/final-facts.json)

Bốn đơn mẫu được tạo qua API cổng chính bằng tài khoản trình diễn, gồm ba đơn **Qua Nếp** chọn **Thanh toán với hộ** và một đơn **Hộ tự ghi** chưa thu tiền. Chạy lại kiểm tra khóa tạo đơn, không phát sinh bản trùng. Lượt thực hiện không xác nhận tiền đã thu, không tạo giao dịch SePay và không sửa số dư lịch sử. [Kết quả tạo đơn mẫu](../../.cache/data-refresh-nep27/operations.json)

## D. Độ phủ lịch

| Kiểm tra | Kết quả |
| --- | --- |
| Phạm vi | 71 dịch vụ, 25 phòng trong 62 ngày theo giờ Việt Nam |
| Khoảng ngày | 29/12/2026–28/02/2027, gồm trả phòng 01/03/2027 |
| Cặp hạng mục/ngày | 5.951/5.952 có ít nhất một phương án hợp lệ, đạt 99,98% |
| Báo giá | 6.213 lượt sử dụng quy tắc giá và sức chứa của backend |
| Kỳ nghỉ nhiều đêm xuyên tháng | 75/75 đạt |

Ngoại lệ thuộc **Phòng đôi – Cô Sáu**, mã `RM-46CDBB07320A20D15D4721E3`, hộ Nhà vườn Cô Sáu – Cồn Chim, đêm **30/12/2026**. API trả trạng thái `OCCUPIED` do có đơn xác nhận. Giữ nguyên đơn. Kiểm tra lại cho thấy **Phòng gia đình – Cô Sáu** còn khả dụng cùng đêm. Vì yêu cầu áp dụng theo từng phòng, ngoại lệ vẫn tính vào một cặp chưa đạt. [Ma trận lịch chính](../../.cache/data-refresh-nep27/coverage-main.json)

Ma trận thử ở số khách tối thiểu của phương thức hợp lệ. Báo giá và khóa sức chứa dùng cùng quy tắc nghiệp vụ với backend, sau đó hoàn tác giao dịch kiểm tra. Các nhóm ghép khách, thuê riêng, thực đơn và thuê theo số lượng đều có phương án đạt. Số lượt kiểm tra báo giá không tương đương số đơn thực tạo.

## E. Kết quả trình diễn và kiểm thử

| Giao diện hoặc luồng | Kết quả quan sát |
| --- | --- |
| Khách khám phá | Đã mở dữ liệu công khai mới trên cổng 5005. [Ảnh Khám phá](../../.cache/data-refresh-nep27/screens/01-khach-kham-pha.png) |
| Thực đơn | Đã mở thực đơn có giá và ảnh món trên cổng 5005. [Ảnh thực đơn](../../.cache/data-refresh-nep27/screens/02-khach-thuc-don.png) |
| Trải nghiệm | Đã thấy một tuần có nhiều khung giờ khả dụng và số chỗ. [Ảnh lịch trải nghiệm](../../.cache/data-refresh-nep27/screens/03-khach-lich-trai-nghiem.png) |
| Lưu trú xuyên tháng | Qua màn hình Khách, đã chọn nhận phòng 28/02 và trả phòng 01/03. Request từ trình duyệt gửi đúng hai ngày và API trả còn phòng. [Ảnh đặt phòng](../../.cache/data-refresh-nep27/screens/04a-khach-luu-tru-xuyen-thang.png) |
| Lịch khách và chi tiết đơn hộ | Đã thấy đơn Qua Nếp và Hộ tự ghi, mở chi tiết đơn và xem tổng tiền, đã thu, còn phải thu. [Lịch khách](../../.cache/data-refresh-nep27/screens/07-ho-lich.png) · [Chi tiết đơn](../../.cache/data-refresh-nep27/screens/07a-ho-chi-tiet-don.png) |
| Lịch mở bán của hộ | Đã chuyển lịch trên cổng 5177 và thấy giờ, sức chứa tối đa, số chỗ còn và trạng thái nhận đặt tại hai tháng. [Tháng 1](../../.cache/data-refresh-nep27/screens/07b-ho-lich-thang-01.png) · [Tháng 2](../../.cache/data-refresh-nep27/screens/07c-ho-lich-thang-02.png) |
| Sổ tiền hộ | Đã thấy hai đơn chưa thu đủ, tổng còn phải thu 171.000 đồng. [Sổ tiền](../../.cache/data-refresh-nep27/screens/09-ho-so-tien.png) |
| Chuyến đi, Tổng quan hộ và Đơn khách | Các màn hình danh sách còn báo lỗi backend trên cổng chính. [Chuyến đi](../../.cache/data-refresh-nep27/screens/05-khach-chuyen-di.png) · [Tổng quan hộ](../../.cache/data-refresh-nep27/screens/06-ho-tong-quan.png) · [Đơn khách](../../.cache/data-refresh-nep27/screens/08-ho-don.png) |
| Admin | Cổng 5173 đã hiện trang đăng nhập. Phiên kiểm tra chưa có tài khoản Admin để chứng minh Dashboard, đơn, quyết toán và giải ngân. [Trang đăng nhập](../../.cache/data-refresh-nep27/screens/10-admin-trang-chinh.png) |
| Kiểm thử tích hợp MySQL cô lập | 132/138 đạt. Sáu ca lỗi ở bộ phòng, liên quan hợp đồng xét duyệt, kiểm tra giữ chỗ, phiên bản và audit. [Log tích hợp](../../.cache/data-refresh-nep27/integration.log) |

Dữ liệu chính chưa có đủ các trạng thái mẫu phần 8–10 của đặc tả, như đơn đang phục vụ, đã hoàn thành, có phụ phí, đang hoàn tiền, đánh giá và tranh chấp. Chưa xác minh trọn vòng các bước chấp thuận yêu cầu riêng, ghi nhiều khoản thanh toán trực tiếp, hoàn thành, hủy hoặc đổi lịch, quyết toán, hoàn tiền và giải ngân qua giao diện của ba vai trò. Bộ kiểm thử trên MySQL cô lập đã chạy các ca thu trực tiếp, hoàn tiền một phần, tranh chấp và giải ngân Mock. Kết quả Mock chỉ xác nhận hành vi trong môi trường cô lập.

## F. Bàn giao

- [Lệnh chạy và hướng dẫn khôi phục](NEP27_DATA_REFRESH.md) gồm `--plan`, thử trên bản sao, áp dụng có kiểm tra mã băm và chạy lại với khóa ổn định. Việc khôi phục dump đã thử trên schema cô lập. Khi cần làm mới sau buổi trình diễn, chạy lại dữ liệu nền an toàn và dùng thao tác nghiệp vụ với đơn mẫu. Chưa có lệnh xóa hàng loạt các giao dịch hoặc đơn phát sinh sau buổi trình diễn.
- [Biên bản xác minh bản sao lưu](../../database-backups/before-showcase-2026-12-28T18-10-49-891Z-ccb60b/verification.json) xác nhận phục hồi thử 80 bảng và 177 tệp ảnh. Dump và ảnh gốc nằm cùng thư mục, dành cho người quản trị được cấp quyền.
- Tài khoản Khách `g1@nep-refresh.example.invalid`, Hộ dân `h01@nep-refresh.example.invalid`. Mật khẩu và tài khoản mẫu khác nằm trong `.cache/data-refresh-nep27/accounts.json`, tệp cục bộ ngoài Git. Admin dùng tài khoản được cấp từ trước.
- Chuỗi trình diễn đã có dữ liệu gồm khám phá → xem thực đơn → chọn lịch. Hộ có thể vào Lịch khách → xem đơn Qua Nếp hoặc đơn Hộ tự ghi → đối chiếu Sổ tiền. Khi diễn tập trên cổng chính, dùng phương thức **Thanh toán với hộ** và dừng ở giao diện ghi thu trước khi có tiền thực nhận.
- Công cụ gồm `backup-before-showcase.mjs`, `refresh-main-demo.mjs`, `nep-refresh-content.mjs`, `nep-refresh-calendar.mjs`, `nep-refresh-menu-photos.mjs`, `nep-refresh-quarantine.mjs`, `nep-refresh-operations.mjs`, `verify-main-demo.mjs` và `capture-nep-refresh.mjs`. Đợt làm mới này không chạy migration.

Bản backend cổng 5000 đang chạy được khởi động trước khi `backend/src/server.js` sửa cách đọc cờ hỗ trợ schema. Tiến trình vẫn dùng kết quả kiểm tra cũ. Phiên tự động chưa được phép dừng tiến trình này. Để xác nhận sau khi nạp bản sửa, dừng backend từ terminal đang chạy rồi khởi động lại bằng lệnh dưới đây trong `backend`. Giữ nguyên các cổng và cấu hình đang dùng. Sau đó kiểm tra lại Chuyến đi, Tổng quan hộ, Đơn khách và các màn hình Admin bằng tài khoản đã cấp.

```powershell
node --env-file-if-exists=.env --env-file=../.cache/sepay-production/production.env src/server.js --sepay-production
```

## Bổ sung dữ liệu cho mục Hộ được đánh giá cao

Sau mốc thống kê ở trên, thêm 9 đánh giá có nhãn **Đánh giá trình diễn** cho 4 hộ mẫu. Mỗi đánh giá gắn với một kỳ nghỉ mẫu đã kết thúc, không thu tiền và không giữ phòng. Tổng số đơn tăng từ 40 lên 49. Một đánh giá có sẵn được giữ nguyên. Các bảng thanh toán, sổ và lệnh chi được đối chiếu trước và sau, kết quả không đổi.

| Hộ hiển thị | Điểm trung bình trên thẻ | Số đánh giá |
| --- | ---: | ---: |
| Nhà vườn Cô Sáu – Cồn Chim | 5,0 | 1 |
| Nhà Bờ Rạch | 4,7 | 3 |
| Vườn Gió Cù Lao | 4,5 | 2 |
| Sân Lúa Bếp Ấm | 4,3 | 3 |
| Hiên Muối Gió | 4,0 | 1 |

API xếp điểm trung bình giảm dần rồi xét số lượt đánh giá khi bằng điểm. Chỉ các đánh giá đã duyệt và còn công khai được tính. Đã đối chiếu thứ tự hiển thị trên cổng 5005. [Ảnh trang Khám phá](../../.cache/data-refresh-nep27/screens/11-khach-ho-danh-gia-cao.png) · [Script bổ sung đánh giá mẫu](nep-refresh-review-fixtures.mjs) · [Bản sao trước cập nhật](../../database-backups/before-showcase-2026-12-28T19-37-53-756Z-1811e2/verification.json)
