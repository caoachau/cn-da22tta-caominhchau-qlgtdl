# 06. Rà soát Backend và API

Runtime thử là `backend/test/support/ui-server.js` trên `127.0.0.1:5094`, `NODE_ENV=test`, provider Mock, bật hợp tác, phục vụ và outbound. Nguồn checkout nghiệm thu `e5cd9da5ebba35d72c641fa1e7e6a7303c3e47d2`. Swagger sống chứa 281 path và 325 operation. [OpenAPI](evidence/json/openapi.json) · [Operation, quyền và phản hồi](evidence/json/api-operation-inventory.json)

| Nhóm kỹ thuật | Kết quả kiểm tra | Giới hạn |
|---|---|---|
| Phân quyền | Vai sống, JWT, phiên, quyền sở hữu và trường bắt buộc kiểm ở router/service. Khách bị từ chối khi đọc Admin/Hộ, người ngoài không đọc được thread. | Không thực hiện kiểm toán hay dò lỗ hổng. |
| API danh mục/đặt chỗ | Phát hành đúng revision công khai. Quote kiểm phòng/slot/sức chứa và không thêm booking. Hold là mutation riêng, lấy lại trạng thái chung theo mã. | Một số endpoint/lỗi vận hành chỉ được kiểm từ unit hoặc hồi quy, không có ca trình duyệt riêng. |
| Vòng đời | Trạng thái booking, đặt chỗ, phục vụ, tiền, quyền hoàn và giải ngân không đồng nhất một nhãn. Bổ sung hoặc điều chỉnh đi qua đề xuất có phiên bản. | Mốc chạy thật của nhà cung cấp và thiết bị không nằm trong lượt này. |
| Hợp đồng lỗi | Lỗi nghiệp vụ có code, HTTP và mã hỗ trợ. UI phản hồi empty/error/retry theo từng màn. Kiểm API từ chối sai vai và sai dữ liệu trong log, không coi HTTP 200 toàn bộ workflow. | Ba lỗi Playwright trước có trace điều hướng, không có HTTP lỗi ở bước dừng. |
| Realtime | `changesRouter` phát theo vai và tài khoản. Các màn theo dõi thay đổi hoặc tải lại. Chat và thông báo có luồng riêng. | Chưa đo độ trễ p95/đường truyền kém. |
| Export và tài chính | Báo cáo, CSV và chứng từ đọc Ledger. Adapter SePay và nguồn Mock tách. | SePay Test Mode trực tiếp và ngân hàng thật `NOT RUN`. |

Mỗi operation Swagger được kiểm kê tĩnh. Những operation nội bộ/động từ mã có trong nguồn router và tệp [mục lục giao diện](evidence/json/ui-source-inventory.json). Trạng thái nghiệm thu tra theo chức năng trong [kiểm kê chức năng](02_FEATURE_INVENTORY.md) và theo lượt trong [log kiểm thử](11_TEST_RESULTS.md).
