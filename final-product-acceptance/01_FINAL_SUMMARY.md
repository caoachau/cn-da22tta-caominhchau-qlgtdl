# Nếp. · Bàn giao F1–F3

## Source Freeze · 17/12/2026

**SOURCE FREEZE – READY FOR F4.** Commit `5e7d585ae836f6c307dd865d3c01410143f6997e` trên nhánh `review/nep-source-freeze`, nối trực tiếp từ F3.2. [Đối chiếu Git](evidence/freeze/git.json) · [Manifest SHA-256](manifest.json)

Chỉ sửa callback làm mới Hợp tác và gia hạn trong `host_cooperation.dart`. Luồng đăng ký hộ, duyệt, kích hoạt, đóng phí Mock và khách đặt dịch vụ đạt trên giao diện với 0 `pageerror`. Kiểm quá trình rời màn trong lúc tải bằng hai yêu cầu được giữ phản hồi. [Hành trình liên vai](06_CROSS_ROLE_E2E_RESULTS.md) · [Đối chứng điều hướng](evidence/freeze/onboard-retry-freeze-cooperation-navigation.json)

**504/504 ca hồi quy và 29/29 kịch bản Playwright đạt** trên mã chốt. Giao dịch chỉ đọc xác nhận dữ liệu Task 2 giữ cùng schema, 114 khung giờ, 37 đơn và lịch BN04. Bản chốt giữ phạm vi MySQL cô lập và Mock. [Hồi quy](11_REGRESSION_RESULTS.md) · [Đối chiếu dữ liệu](evidence/freeze/demo-read-only.json)

Đã dọn 355.553.997 byte bản debug và tệp tạm. Phát hiện ngoài phạm vi và giới hạn Android, SePay trực tiếp, production được ghi riêng. F4 chờ yêu cầu riêng của chủ dự án. [Dọn tệp tạm](evidence/freeze/cleanup.json) · [Giới hạn](13_KNOWN_LIMITATIONS.md) · [Điều kiện chuyển F4](14_F4_READINESS.md)

## Cập nhật F3.2 · 17/12/2026

Nhánh `review/nep-f3-2`, commit `9a25d9bd1e04aabfb218ebfd2f6a08eae78428e8`, nối từ mốc F3.1. Trang Giải ngân của Admin đã có đường lập lệnh từ khoản đang chờ. Sau khi quyết toán, Admin mở đúng hộ và đơn, xem người nhận đã xác minh, xác nhận số tiền, ghi chuyển và đối soát Mock. Ca 400.000đ đối chiếu phí 12.000đ và sổ hộ nhận đúng 388.000đ. [Hành trình liên vai](06_CROSS_ROLE_E2E_RESULTS.md) · [Ma trận nghiệm thu](12_PRODUCT_ACCEPTANCE_MATRIX.md)

F3.2 giữ cơ chế tài chính, Ledger, Voucher và BALANCE_EXPIRED của các mốc trước. Kiểm thử dùng MySQL cô lập và thanh toán Mock. Hồ sơ F3.1 được lưu cùng manifest trước khi cập nhật. [Hồi quy](11_REGRESSION_RESULTS.md) · [Manifest F3.1](evidence/f31/manifest-f31.json) · [Điều kiện F4](14_F4_READINESS.md)

**503/503 ca baseline và 1/1 ca MySQL mới đạt theo các lượt riêng.** Playwright đạt 16/16 baseline và 9/9 ca bổ sung F3.1. Trong bốn ca mới, ba ca đạt. Ca kích hoạt hộ đi hết nghiệp vụ đến đơn 150.000đ nhưng FAIL vì lỗi Flutter debug khi quay lại từ Hợp tác và gia hạn. Mức nghiệm thu toàn sản phẩm là PARTIAL. Đã dọn bản Flutter Web debug và tệp tạm F3.2, giải phóng khoảng 484 MB. [Chi tiết hồi quy](11_REGRESSION_RESULTS.md) · [Lỗi còn lại](09_BUG_REGISTER.md) · [Dọn tệp tạm](evidence/f32/cleanup.json) · [Manifest SHA-256](manifest.json)

## Cập nhật F3.1 · 17/12/2026

Nhánh `review/nep-f3-1`, commit `bba4e3765c5b42f4cdcc520a670f83329fc6e71a`, nối trực tiếp từ mốc F1–F3. Đã khắc phục và kiểm lại đúng bốn lỗi P2. Hồi quy đạt **503/503** ca và **16/16** Playwright baseline. Mức nghiệm thu toàn sản phẩm vẫn là **PARTIAL** theo phạm vi UI và môi trường Mock đã kiểm. [Kết quả sửa](10_FIX_AND_APPROVAL_REGISTER.md) · [Hồi quy F3.1](11_REGRESSION_RESULTS.md) · [Hành trình liên vai](06_CROSS_ROLE_E2E_RESULTS.md)

## Kết quả F1–F3 trước chỉnh sửa

**Kết quả PARTIAL.** Đủ trình diễn các hành trình đã xác minh trên Flutter Web, React Admin và MySQL cô lập với Mock. Mốc ứng dụng 027b7731e865b58c7c82e59c49cc62bcb59501a4. Dữ liệu chuẩn Task 2, ngày D 16/12/2026.

1. **F1** thêm BN04 lên lịch, hai ảnh WebP biên tập và sửa tiêu đề trùng ở H05. Bộ chuẩn có 114 khung, 37 đơn, 12 hộ và 17 điểm. Còn ba banner và 279 vị trí ảnh chờ nguồn đủ quyền. [Media và dữ liệu](02_MEDIA_AND_DATA_RESULTS.md)
2. **F2** có minh chứng 12 hành trình với kết quả tách UI, API và nhánh. Một phòng có PASS UI qua khách, hộ và Admin Mock. Check-in và hoàn thành, giỏ đa hộ đã chạy UI. Phụ phí, đánh giá, tranh chấp và giải ngân có đối chứng nhánh. [Kết quả liên vai](06_CROSS_ROLE_E2E_RESULTS.md)
3. **F3** 502/502 ca của bốn bộ tự động PASS. Playwright có 14 PASS và 2 FAIL trên 16 kịch bản duy nhất. Bốn lỗi ứng dụng P2 chờ duyệt, một lỗi dữ liệu P3 đã sửa. Không ghi nhận P0/P1 trong các ca đã chạy. [Hồi quy](11_REGRESSION_RESULTS.md) · [Lỗi và quyết định sửa](09_BUG_REGISTER.md)

## Môi trường chốt

F3.1 chạy trên các schema MySQL cô lập, dùng thanh toán Mock. Kiểm dữ liệu Task 2 xác nhận vẫn có 114 khung và 37 đơn. Các ref trước đó và thay đổi sẵn có trên nhánh chính được đối chiếu theo SHA-256. Bản Flutter Web debug và thư mục Playwright tạm được dọn sau kiểm thử. [Git F3.1](evidence/f31/git.json) · [Dữ liệu Task 2](evidence/f31/demo-ui.json) · [Dọn bản tạm F3.1](evidence/f31/cleanup.json) · [Manifest SHA-256](manifest.json)

F3.1 dừng ở bàn giao. Chủ dự án xem mức bao phủ của các hành trình mới, các giới hạn còn lại và cửa sổ hiển thị BN04 trước khi quyết định chuyển F4. [Điều kiện F4](14_F4_READINESS.md) · [Ma trận 51 chức năng và 86 yêu cầu tài chính](12_PRODUCT_ACCEPTANCE_MATRIX.md) · [Hướng dẫn demo](../task2-data-implementation/SEED_AND_RESTORE_GUIDE.md)
