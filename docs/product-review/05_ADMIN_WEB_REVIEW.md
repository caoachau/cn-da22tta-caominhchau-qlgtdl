# 05. Rà soát React Admin

Trang sau đăng nhập là **Tổng quan quản trị**. Sidebar có 12 mục quản trị và 13 mục tài chính. Chi tiết và quyết định công việc mở đúng nhóm. Bộ rà soát đi qua toàn bộ 25 mục Sidebar và ghi ảnh viewport thực. [Nguồn navigation](../../frontend/admin-web/src/App.jsx:56) · [Nguồn các mục tài chính](../../frontend/admin-web/src/FinancePages.jsx:8) · [Chỉ mục ảnh](evidence/SCREEN_INDEX.md#admin)

| Nhóm | Đã kiểm | Điều còn lại |
|---|---|---|
| Duyệt hộ, điểm, phòng, trải nghiệm | Ca duyệt bản chờ, từ chối có lý do, duyệt ảnh riêng thành ảnh công khai và đối chiếu danh mục. Sản phẩm/bài viết có trang riêng và hợp đồng xét duyệt. | Cần thao tác thêm sản phẩm/banner trên nhiều bộ dữ liệu UI. |
| Tài khoản | A tìm theo email/mã, khóa/mở và xóa tài khoản thử. K không vào Admin qua UI/API. | Phạm vi 3 vai hiện hành, chưa nghiệm thu phân tách nhiệm vụ vận hành kế toán thực. |
| Đơn và phản ánh | Xem cùng mã, trạng thái, giá; mở Ledger trong chi tiết. Ca Chrome xử lý phản ánh và trả kết quả đạt. | Trang có cả tài chính đơn và tài chính tập trung, người mới cần biết lối nào cho tác vụ nào. |
| Tài chính | Các trang tổng quan, giao dịch, quyết toán, hoàn, giải ngân, công nợ, đối soát, chi phí, báo cáo, tranh chấp, hợp tác, chính sách, Voucher mở riêng. | Ảnh màn tệp tin mở không chứng minh mọi thao tác. Lệnh tiền ra chỉ Mock. |
| Báo cáo và phân trang | API lọc nghiệp vụ, CSV lấy trang và theo bộ lọc. Hồi quy frontend có case nhiều trang và lợi nhuận âm. | Lọc sâu từ KPI, định dạng ngày của trình duyệt và thao tác ở bảng hẹp cần đo thêm. |

**Trạng thái giao diện.** Các trang dùng loading, empty, ErrorNotice và retry theo remote state. Khi thao tác nhạy nghiệp vụ có hộp lý do/xác nhận. Ảnh với danh sách trống có thể là fixture chưa có mục tương ứng. Một lượt phản hồi API `200` hoặc một ảnh khởi động không thay cho kiểm thử ứng xử khi API lỗi. [Frontend unit và Chrome](11_TEST_RESULTS.md)
