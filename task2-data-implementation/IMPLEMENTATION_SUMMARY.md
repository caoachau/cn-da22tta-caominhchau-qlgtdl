# Nếp. Task 2 – Bàn giao dữ liệu demo

Bộ `nep-t2-design-v1` đã qua kiểm tra SHA-256, đối chiếu đủ 25 cặp CSV/JSON đến từng giá trị và kiểm quan hệ. Bộ seed chạy với backend ở commit `027b7731e865b58c7c82e59c49cc62bcb59501a4`, MySQL 8.4.11 cô lập và Mock. Ngày D là **16/12/2026** theo Asia/Ho_Chi_Minh.

Đã nạp 12 hộ, 17 điểm, 16 phòng, 60 dịch vụ, 63 offer, 27 món, 20 đặc sản, 16 bài viết, 1 banner, 16 tài nguyên, 114 khung giờ, 3 lịch chặn và 37 đơn. Đã kiểm chứng các trạng thái H09–H12. BN01 có ảnh địa phương với giấy phép tái sử dụng. Hai ảnh có giấy phép được giữ trong bộ biên tập, bốn banner còn chờ ảnh.

Đã chạy API các ca giữ chỗ, sức chứa, giới hạn xe, đổi lịch, hủy, hoàn Mock và sổ đơn trực tiếp. Hai nhánh tách biệt chứng minh H11 mở bán, hết hạn giữ, khách đến, hoàn thành, duyệt đánh giá/phản hồi, phụ phí, ghi chú dị ứng, quyết toán, giải ngân, phục vụ một phần và tranh chấp. Trong schema chuẩn, H11 còn chờ duyệt và chưa có đánh giá lịch sử. Bảy bản ghi NepQuality/probe được tái phân loại trong schema thử cũ.

Đã kiểm tra Flutter khách, Flutter hộ H05 và React Admin trong chế độ phát triển. Bản biên dịch tạm Flutter đã được dọn. API test và React Admin đang chạy để xem dữ liệu. [Minh chứng](CROSS_ROLE_RESULTS.md)

## Hồ sơ

- [Nghiệm thu T2-F01 đến T2-F10](FINAL_ACCEPTANCE.md)
- [Thống kê thiết kế và số thực tế](DATA_INVENTORY_ACTUAL.md)
- [Taxonomy và đối chiếu danh mục](TAXONOMY_VERIFICATION.md)
- [Nội dung, nguồn và ảnh](CONTENT_AND_MEDIA_SOURCES.md)
- [Kịch bản vận hành](OPERATIONAL_SCENARIOS.md)
- [Mười hành trình liên vai](CROSS_ROLE_RESULTS.md)
- [Hướng dẫn chạy và tái tạo](SEED_AND_RESTORE_GUIDE.md)
- [Kịch bản trình diễn ba vai](DEMO_RUNBOOK.md)
- [Hạn chế và phần chưa chạy](KNOWN_LIMITATIONS.md)
- [Manifest](manifest.json) · [Dữ liệu đã hoàn thiện](data-prepared.json) · [Kiểm đầu vào](validation-design.json) · [Đối chiếu API](validation-verification.json)

Đợt này dùng các script trong thư mục bàn giao. API, frontend, migration và cấu hình ứng dụng dùng nguyên ở worktree chốt. Kết quả dùng để nghiệm thu dữ liệu theo phạm vi thực tế trong các bảng.
