# Phương án nạp, chạy lại và xác minh

## Phân giải dữ liệu

1. Nạp manifest và kiểm phiên bản, hash, tổng, trùng mã, dữ liệu nhạy cảm và đồ thị ref. Lấy D theo Asia/Ho_Chi_Minh. Gói bàn giao chỉ chứa dữ liệu thiết kế, không là tập request chạy trực tiếp.
2. Dựng schema MySQL test mới qua harness và khóa vào **một run marker**. Trước khi ghi: kiểm NODE_ENV=test, cấu hình explicit TEST_DATABASE_URL khác mục tiêu ứng dụng, tên schema theo harness và đối chiếu marker sở hữu bằng kết nối chỉ đọc. Kiểm schema id trong tiến trình cùng container MySQL/test. API health và localhost chỉ là tín hiệu phụ. Kiểm receipt summary source DEMO, driver Mock, cooperation/fulfillment/outbound flags đúng nhánh. Từ chối endpoint hoặc schema không trùng bản đồ run. Không dùng script hướng API chính.
3. Tạo tài khoản thử (15 khách, 12 tác nhân hộ và một Admin từ harness), tạo category, hồ sơ và điểm. P01 ánh xạ kết quả duyệt hồ sơ. Với H11 tại checkpoint chưa duyệt, để P01 là đề xuất. H12 tạo hồ sơ và điểm qua API, phần dịch vụ/lịch theo trạng thái mẫu. Lấy ID thực theo payload response và kiểm actor chủ hộ. Mã thiết kế là ổn định, code của rooms/services/products do server sinh. Chỉ categories và resources có trường code từ client ở đây.
4. Dùng API tạo phòng/dịch vụ/offer, lắp addons từ cây menu theo đúng schema, đưa categoryId và placeId theo checkpoint mapping. Upload ảnh đã duyệt quyền, sắp xếp bìa và album trước khi gửi. Tạo bài viết qua kind/title/body và Admin duyệt. Banner cần HTTPS URL thỏa điều kiện hiện hành. Thiếu ảnh/bài xác minh thì giữ DRAFT/không kích hoạt ở ca sản phẩm liên quan, đối chiếu mức dữ liệu đã chuẩn bị.
5. Tạo hợp tác qua điều khoản, payout thử, invoice Mock, xác minh và trả phí Mock. Thiết lập H09 có kỳ còn ≤7 ngày và H10 có lịch sử trả phí lúc kỳ còn hiệu lực. Không gán operation_status hay trạng thái hợp tác bằng SQL. Mốc hợp tác sử dụng clock theo tx.databaseNow; xem runtime policy để lên ngày đầu kỳ đúng.
6. Tạo đồ dùng rồi slot, bật offer theo lịch, tạo lịch chặn trước các đơn tương lai có liên quan và kiểm block không xâm phạm cam kết. Tạo booking qua quote/confirm, riêng luồng trực tiếp dùng API ngoài kênh, ghi thu theo sổ đơn trực tiếp. Nạp invoice, receipt Mock và quyền phục vụ theo từng kịch bản. Quyết toán/lệnh xuất tiền tiếp tục theo API hiện tại khi đủ điều kiện.
7. Chụp checkpoint theo nhánh. Calendar có clock ứng dụng riêng và một số truy vấn dựa UTC_TIMESTAMP, trong khi harness đổi đồng hồ tx.databaseNow cho luồng fixture Mock được hỗ trợ. Khoảng thời gian giữ và realtime chỉ được đánh giá bằng dữ liệu API thực cho đúng clock. Chạy nhánh lịch sử, đang giữ và tương lai trên schema độc lập hoặc tiến thời gian có kiểm soát; không gộp kết quả nhiều mốc thành một snapshot vận hành. Ca cần thời gian mà harness không mô phỏng đầy đủ ghi BLOCKED trước khi nạp, không sửa DB hay fake trạng thái.

## Dựng mới, tiếp tục và khôi phục

| Hình thức | Đầu vào/tag | Hành động và điều kiện |
|---|---|---|
| Dựng mới | datasetVersion + runId + D + hash assets + schema marker | Lấy ID và token mới. Dùng idempotency cho lệnh có hỗ trợ; request key gồm dataset/run/entity/operation, khớp payload không thay đổi. |
| Tiếp tục do gián đoạn | Cùng run, D, dữ liệu và schema marker | Đọc checkpoint và GET xác minh ID/chủ thể/phiên bản. Kết quả chưa rõ phải đối chiếu operation key hoặc tra cứu có quyền. Resource code/Category code tra lại. Route thiếu idempotency không thử POST mù; cần bản ghi liên kết/việc cần xử lý. |
| Thay D hoặc thay phiên bản | Run mới và schema mới trong thử nghiệm | Không dùng idempotency key cũ cho thời gian/giá mới. Giữ bản log cũ và diff manifest. |
| Khôi phục | Manifest + ảnh gốc + backup cùng run được duyệt | Ưu tiên dựng schema thử và nạp lại. Backup kỹ thuật phải đóng băng cùng điểm DB/media, lưu list object key, mã băm, phiên bản migration, clock và env Mock. Chỉ restore vào schema thử sở hữu. |

## Điều kiện nghiệm thu dữ liệu sau khi nạp

| Nhóm | Kiểm |
|---|---|
| Định danh | Đếm theo loại và theo hộ, kèm các kế hoạch giữ ngoài DB. Kiểm stable code → API id, ref cùng tenant, không trùng trong một run. |
| Taxonomy | Chọn nhóm dịch vụ từ cả ba app, kiểm 4 trải nghiệm + 3 probe nếu chuyển. So category cũ/mới, các offer active và snapshot của những đơn đã cam kết. |
| Nội dung | So bản nháp/gửi/công bố, ảnh bìa/album/avatar và HTTP tải. Map có tọa độ/link khi đã xác minh; các điểm mô phỏng chưa có link để trống. |
| Khung giờ | Kiểm slot ở đúng điểm, đúng offer, không overlap với block, prep hoặc cleanup. Kiểm trống/gần đầy/đầy qua quote thật, mất hiệu lực theo thời gian. |
| Đặt chỗ | Một request key có trạng thái đối chiếu; so đủ từng hạng mục, reservation set và release sau từ chối/hủy/hết hạn, UI hai vai cùng mã. |
| Hợp tác/tài chính | H09/H10 đúng kỳ, receipt DEMO/MOCK, mỗi dấu ghi nhận và lệnh tiền ra hợp lệ, Ledger cân. OFFLINE tách nguồn, không áp Voucher mới hay đổi BALANCE_EXPIRED. |
| Quan sát | Ghi rõ kết quả, status code, thời điểm +07, commit và schema marker đã băm. So expected checkpoint với dữ liệu API; giữ lịch sử FAIL và BLOCKED. |

Kiểm tra thiết kế đã chạy schema Zod từ worktree chốt cho dữ liệu API sau phân giải tạm ID/giờ, đối chiếu hợp đồng article/banner và kiểm phát hiện đụng phòng, số người và hai slot 8/8 hoặc 7/8 ở các checkpoint thiết kế. [Kết quả kiểm tra offline](verification.json). Việc nạp, thực thi API và chạy demo chờ phê duyệt riêng. Không sử dụng chứng từ tài chính thật.
