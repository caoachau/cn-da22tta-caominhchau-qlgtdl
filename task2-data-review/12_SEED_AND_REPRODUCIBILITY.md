# Seed, fixture và tái tạo môi trường

| Tệp hoặc nhóm | Mục đích | Điều kiện và khả năng chạy lại |
|---|---|---|
| backend/test/docker-compose.yml, prepare-test-database.js | MySQL 8.4 test trên cổng 3307 và schema control | Chỉ kết nối mục đích kiểm thử. test:db:down dùng down --volumes nên sẽ xóa dữ liệu test hiện có nếu chạy |
| backend/test/support/config.js, mysql.js | Validate NODE_ENV=test, schema ctp_test_*, tạo schema có marker sở hữu | Hỗ trợ legacy/current/survey. Dùng tên ngẫu nhiên, đối chiếu marker trước khi dọn. Không đóng vai trò backup lâu dài |
| backend/test/support/ui-server.js | Tạo schema survey, tài khoản Admin, temp media local, tuỳ chọn Mock/hợp tác/fulfillment | Phiên test độc lập. Mất schema/ảnh khi teardown theo vòng đời. Không dùng backend/.env |
| NepQuality demo/seed-nep-demo.mjs | Đăng ký qua Auth, tạo hồ sơ, gửi/duyệt, hợp tác, tạo điểm/phòng/dịch vụ/gói/sản phẩm, upload và đơn | Loopback 5096, xác nhận source DEMO/cooperation, cho phép đúng danh mục hộ. Tìm lại theo email/tên, dùng offset +2…+6 ngày theo +07:00 và xác định slot qua giờ thực |
| NepQuality demo/verify-nep-demo.mjs | Đọc kiểm public/catalog và danh sách đơn | Kỳ vọng đúng 4 hộ, 8 điểm, 4 phòng, 12 dịch vụ, 4 sản phẩm, 8 đơn. Không áp chặt lên schema demo đã có lượt probe ngoài bộ gốc |
| backend/scripts/seed-tra-vinh-demo.cjs | Seed Trà Vinh demo cũ, tùy ảnh và kiểu hộ theo cấu hình | Có lựa chọn loopback 5009 hoặc 5000. Cổng loopback không đảm bảo DB cô lập. Không chạy trong khảo sát |
| backend/scripts/complete-tra-vinh-demo.cjs | Tiếp tục/bổ sung luồng demo cũ | Có thao tác ghi, cần xem env đích trước khi dùng |
| backend/scripts/seed-primary-tra-vinh.mjs | Điều phối seed vào API chính cổng 5000 | Nằm ngoài phương án tái tạo môi trường cô lập. Đã kiểm kê source, không thực thi |
| backend/scripts/diversify-tra-vinh-demo-photos.mjs | Đổi album và ảnh Trà Vinh | Dùng API cổng 5000, cần file ảnh và quyền ghi. Không dùng cho kiểm kê |
| backend/scripts/publish-tra-vinh-photo-banners.mjs | Banner với metadata nguồn từ Wikimedia Commons | Script ghi qua API cổng 5000 và có đọc nguồn ảnh ngoài. Không chạy trong đợt này |
| backend/test/integration, frontend/admin-web/e2e | Fixture theo test case và schema độc lập | Dữ liệu tạm dùng kiểm quy tắc, không ước lượng số lượng catalog demo và không gộp vào thống kê MySQL đang chạy |

NepQuality đối chiếu tài khoản, tên nội dung, ID từ server, dấu đã duyệt và ảnh hiện có; có thể tiếp tục một số phần nạp dở. Booking sử dụng khóa theo kịch bản và ID hộ, thanh toán theo ID đơn. Giá, ngày và quote thay nhau theo thời điểm, nên idempotency cho request giống nhau không chứng minh chạy lại toàn bộ seed một cách an toàn trên schema đã tiến trạng thái. Chạy lại có thể đụng giữ chỗ, lệnh đã xử lý hoặc guard danh mục khi đã có dữ liệu probe. Vòng này đọc và đối chiếu manifest gốc, không chạy seed để đo mutation.

**Phương án tái tạo để duyệt**  
Dùng manifest tổng hợp có mã ổn định theo chủ thể/điểm/offer, lấy ID từ API sau khi tra mã. Dùng giờ gốc theo múi giờ Việt Nam truyền rõ, quy tắc offset và phiên bản fixture. Tách chế độ nạp vào schema mới với chế độ tiếp tục nạp có checkpoint. Kiểm tra trước khi chạy rằng endpoint test thực sự gắn schema cô lập và Mock. Đối chiếu mỗi bước bằng tenant, key, ảnh SHA-256, http status, lịch công khai và số tiền theo nguồn. Khôi phục bằng dựng schema thử mới, nạp lại manifest/ảnh có giấy phép và kiểm chứng kết quả; với snapshot kỹ thuật phải lưu đồng bộ DB và media. Các script đọc trong evidence dùng cho khảo sát, không phải script seed hay khôi phục. Script nguồn phụ thuộc module repo, chạy trong thư mục .cache của worktree chốt. Các script quan sát trình duyệt lấy thông tin đăng nhập Admin test từ NEP_TASK2_DEMO_ADMIN_PASSWORD, chỉ để lấy phiên trên 5257.