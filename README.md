<a id="dau-trang"></a>

<div align="center">

<img src="docs/images/nep-banner.svg" width="100%" alt="Nếp · Vị di sản đậm tinh hoa. Nhà vườn, hàng dừa và con thuyền trên sông lúc bình minh.">

# Nếp · Du lịch cộng đồng

**Xây dựng ứng dụng hỗ trợ hộ dân quản lý và giới thiệu dịch vụ du lịch cộng đồng**

🎓 Đồ án chuyên ngành · Đại học Trà Vinh

[**📖&nbsp;Báo&nbsp;cáo**](thesis/pdf/BaoCao_DoAn.pdf) · [**🎞️&nbsp;Slide**](thesis/abs/BaoCao_BaoVe.pptx) · [**🖼️&nbsp;Poster**](thesis/abs/Poster.pdf) · [**🚀&nbsp;Cài&nbsp;đặt**](#cai-dat)

![Flutter](https://img.shields.io/badge/Flutter-02569B?style=flat-square&logo=flutter&logoColor=white)
![React](https://img.shields.io/badge/React-173D46?style=flat-square&logo=react)
![Node.js](https://img.shields.io/badge/Node.js-28734A?style=flat-square&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-303B39?style=flat-square&logo=express&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-166085?style=flat-square&logo=mysql&logoColor=white)

</div>

## 🌿 Khám phá Nếp

Nếp giúp hộ dân giới thiệu nơi lưu trú, bữa ăn, trải nghiệm và đặc sản địa phương. Khách xem giá, chọn lịch còn chỗ và theo dõi đơn trong **Chuyến đi**. Hộ quản lý cả khách đặt qua ứng dụng lẫn khách liên hệ trực tiếp trên cùng **Lịch đón khách**.

<div align="center">

[Hồ sơ đồ án](#ho-so) · [Người dùng](#nguoi-dung) · [Đặt chỗ](#dat-cho) · [Kiến trúc](#kien-truc) · [Dữ liệu](#du-lieu) · [Cài đặt](#cai-dat) · [API](#api) · [Kiểm thử](#kiem-thu)

<table>
  <tr>
    <th width="33%">🧭 Khám phá dịch vụ</th>
    <th width="34%">📅 Chọn lịch phục vụ</th>
    <th width="33%">🏡 Giá và sức chứa</th>
  </tr>
  <tr>
    <td align="center" valign="top"><a href="docs/images/kham-pha.png"><img src="docs/images/kham-pha.png" alt="Khách khám phá dịch vụ và các hộ được đánh giá cao" width="240"></a></td>
    <td align="center" valign="top"><a href="docs/images/chon-lich.png"><img src="docs/images/chon-lich.png" alt="Khách chọn ngày, số người và khung giờ cho bữa ăn" width="240"></a></td>
    <td align="center" valign="top"><a href="docs/images/thiet-lap-gia.png"><img src="docs/images/thiet-lap-gia.png" alt="Hộ chọn hình thức phục vụ, giá mỗi khách và sức chứa" width="240"></a></td>
  </tr>
</table>

</div>

<a id="ho-so"></a>

## 🎓 Hồ sơ đồ án

| Tài liệu | Liên kết |
| --- | --- |
| 📑 Báo cáo đồ án | [Đọc bản PDF](thesis/pdf/BaoCao_DoAn.pdf) · [Tải bản Word](thesis/doc/BaoCao_DoAn.docx) |
| 🎤 Bảo vệ đồ án | [Slide PowerPoint](thesis/abs/BaoCao_BaoVe.pptx) · [Poster PDF](thesis/abs/Poster.pdf) |
| 📆 Báo cáo tiến độ | [Tuần 1](progress-report/BCTD_Tuan_1_Cao_A_Chau.doc) · [Bổ sung tuần 1](progress-report/BCTD_Tuan1_Bo_sung_Cao_A_Chau.docx) · [Tuần 2](progress-report/BCTD_Tuan2_Cao_A_Chau.doc) · [Tuần 3](progress-report/BCTD_Tuan3_Cao_A_Chau.doc) |
| 💻 Chạy hệ thống | [Cài đặt và dữ liệu thử](setup/) · [Tra cứu mã nguồn](scr/) · [MySQL kiểm thử bằng Docker](docker/) |

<details>
<summary><strong>📍 Thông tin đồ án và khảo sát tại Cồn Chim</strong></summary>

| Nội dung | Thông tin |
| --- | --- |
| Sinh viên thực hiện | Cao Á Châu · MSSV 110123206 · DA23TTA |
| Liên hệ sinh viên | [Chaucao4325@gmail.com](mailto:Chaucao4325@gmail.com) · 0385 447 367 |
| Giảng viên hướng dẫn | TS. Thạch Kọng Saoane |
| Đơn vị | Khoa Công nghệ thông tin, Trường Kỹ thuật và Công nghệ, Đại học Trà Vinh |
| Địa bàn khảo sát | Điểm du lịch cộng đồng Cồn Chim, xã Hòa Minh, tỉnh Vĩnh Long |
| Phỏng vấn | 6 hộ dân và 18 khách du lịch |
| Khảo sát trực tuyến | 25 lượt phản hồi, thống kê riêng với 24 hồ sơ phỏng vấn |

Đồ án tập trung vào hoạt động của từng hộ. Việc tự động lập lịch trình theo ngân sách và điều phối khách đoàn giữa nhiều hộ, hợp tác xã hoặc đơn vị lữ hành nằm ngoài phạm vi hiện tại.

</details>

<a id="nguoi-dung"></a>

## 👥 Người dùng và chức năng

Hệ thống có ba giao diện và bốn nhóm người dùng. Khách vãng lai và khách thành viên dùng chung ứng dụng Khách. Chọn tên nhóm để mở sơ đồ Use Case tương ứng.

| Nhóm người dùng | Chức năng chính |
| --- | --- |
| [Khách vãng lai](docs/images/uc-khach-vang-lai.png) | Tìm kiếm theo danh mục và khu vực, xem hộ dân, giá, lịch, đánh giá công khai và vị trí trên bản đồ. |
| [Khách thành viên](docs/images/uc-khach-thanh-vien.png) | Lưu mục yêu thích, đặt dịch vụ, đặt mua đặc sản để nhận tại hộ, nhắn tin, theo dõi thanh toán, yêu cầu đổi lịch, hủy đơn, đánh giá và gửi phản ánh. |
| [Hộ dân](docs/images/uc-ho-dan.png) | Đăng ký và cập nhật hồ sơ, quản lý điểm phục vụ, phòng, dịch vụ, sản phẩm, giá và nguồn lực. Mở lịch, báo nghỉ, ghi đơn, đón khách, ghi thu và theo dõi sổ tiền. |
| [Quản trị viên](docs/images/uc-quan-tri.png) | Xét duyệt hồ sơ hộ, quản lý tài khoản, hợp tác, danh mục và nội dung. Theo dõi đơn, xử lý phản ánh và tranh chấp, kiểm tra giao dịch, phí, quyết toán và giải ngân. |

<a id="dat-cho"></a>

## 🎫 Từ mở bán đến hoàn thành đơn

1. **Mở bán.** Sau khi hồ sơ được duyệt, hộ đủ điều kiện tự công bố nội dung, thiết lập giá và mở lịch. Quản trị viên có thể can thiệp khi nội dung cần xử lý.
2. **Chọn dịch vụ.** Khách chọn phòng theo ngày lưu trú hoặc chọn buổi phục vụ theo giờ. Giỏ nhóm các hạng mục theo hộ. Thêm vào giỏ chưa giữ chỗ.
3. **Đặt chỗ.** Máy chủ kiểm tra lại báo giá, số khách, lịch và nguồn lực. Với lịch công khai đủ điều kiện, khách đặt trực tiếp. Khách có thể gửi yêu cầu riêng khi cần thỏa thuận ngoài lịch hoặc vượt khả năng phục vụ hiện tại.
4. **Phục vụ.** Hộ theo dõi ngày khách đến, ghi nhận kết quả phục vụ và đề xuất thay đổi khi cần. Khách xem nội dung điều chỉnh và chấp thuận hoặc từ chối theo từng trường hợp.
5. **Kết thúc.** Các bên theo dõi trạng thái đơn, số tiền còn phải trả, khoản hoàn và kết quả xử lý phản ánh. Khách có thể đánh giá đơn đủ điều kiện.

### 📅 Lịch và nguồn đơn

> **Một buổi ăn ghép có 8 chỗ.** Khi hộ ghi đơn trực tiếp cho 3 khách, ứng dụng khách hiển thị **còn 5 chỗ** nếu chưa có lượt đặt hoặc giữ chỗ nào khác. Sức chứa tối đa của buổi vẫn là 8 khách.

| Thuộc tính | Cách hệ thống xử lý |
| --- | --- |
| Nguồn đơn | **Qua Nếp** (`ONLINE`) do khách đặt trên ứng dụng. **Hộ tự ghi** (`OFFLINE`) do hộ tạo, kể cả khi khách chưa có tài khoản. |
| Loại lịch | **Theo lịch đã mở** (`PUBLIC`) hiển thị cho khách. **Lịch phát sinh** (`PRIVATE`) dùng nội bộ. Các buổi giao nhau có chung giới hạn phục vụ vẫn dùng chung sức chứa. |
| Hình thức phục vụ | Phương thức bán quyết định ghép khách hay phục vụ riêng. Lịch phát sinh không tự động khóa cả buổi. |
| Nhận đơn từ hộ | Hộ cấp mã dùng một lần, có hiệu lực 24 giờ. Khách đăng nhập và xác thực lại để liên kết đơn hiện có với Chuyến đi. Cấp lại mã sẽ vô hiệu hóa mã cũ. |

### 💳 Thanh toán

**Trạng thái đặt chỗ và trạng thái thu tiền được theo dõi riêng.** Với dịch vụ công khai đủ điều kiện, hai lựa chọn có cách xác nhận khác nhau.

| Khách lựa chọn | Khi nào đơn được xác nhận? | Bên nhận và ghi nhận tiền |
| --- | --- | --- |
| Thanh toán với hộ | Ngay sau khi máy chủ kiểm tra thành công. Đơn có thể đã xác nhận nhưng chưa thu tiền. | Hộ ghi nhận từng khoản tiền mặt hoặc chuyển khoản trực tiếp, theo dõi số đã thu và còn phải thu. |
| Chuyển khoản VietQR | Đơn chờ thanh toán trong thời hạn giữ chỗ. Hệ thống xác nhận khi đối soát hợp lệ và nhận đủ tiền. | Tiền đi vào tài khoản của nền tảng. Nếp đối chiếu giao dịch qua SePay và theo dõi nghĩa vụ hoàn tiền, quyết toán, chi trả. |

Khoản chuyển thẳng cho hộ được ghi vào sổ thu của hộ. Chỉ khoản nền tảng thực nhận mới đi vào quy trình quyết toán và giải ngân của Nếp. Việc lập lệnh chi trong hệ thống chưa chứng minh tiền đã đến tài khoản người nhận.

<a id="kien-truc"></a>

## 🧩 Kiến trúc và mã nguồn

Hai ứng dụng Flutter dùng chung thư viện `tourism_ui`. Website quản trị dùng React và Vite. Cả ba gọi cùng một REST API viết bằng Node.js và Express. Backend kiểm tra quyền, giá và sức chứa trước khi ghi dữ liệu vào MySQL.

[![Kiến trúc tổng thể hệ thống Nếp gồm ba tầng giao diện, xử lý nghiệp vụ và dữ liệu](docs/images/kien-truc.png)](docs/images/kien-truc.png)

Sơ đồ minh họa cấu hình kiểm thử với tài chính mô phỏng. Máy chủ ứng dụng chính có thể kết nối SePay khi được cấu hình riêng.

Kho mã dùng npm workspaces tại thư mục gốc. [Mục lục mã nguồn](scr/) dẫn đến các thư mục mà npm, Flutter và Render sử dụng trực tiếp.

| Đường dẫn | Nội dung |
| --- | --- |
| [setup](setup/) | Hướng dẫn cấu hình, chạy ba giao diện và chuẩn bị dữ liệu thử |
| [scr](scr/) | Điểm vào của từng ứng dụng và thư viện dùng chung |
| [progress-report](progress-report/) | Báo cáo tiến độ theo tuần |
| [thesis](thesis/) | Báo cáo Word trong `doc/`, PDF trong `pdf/`, slide và poster trong `abs/` |
| [backend/src](backend/src/) | Xác thực, hồ sơ hộ, danh mục, phòng, lịch, đặt chỗ, sản phẩm, tài chính và REST API |
| [backend/migrations](backend/migrations/) | Các phiên bản cấu trúc MySQL theo thứ tự áp dụng |
| [frontend/mobile-app/flutter_khach](frontend/mobile-app/flutter_khach/) | Ứng dụng Khách, mở thẳng trang Khám phá |
| [frontend/mobile-app/flutter_ho](frontend/mobile-app/flutter_ho/) | Ứng dụng Hộ dân, yêu cầu đăng nhập để quản lý |
| [frontend/mobile-app/tourism_ui](frontend/mobile-app/tourism_ui/) | Giao diện, trạng thái, kết nối API và thành phần dùng chung |
| [frontend/admin-web](frontend/admin-web/) | Website quản trị và kiểm thử Playwright |
| [scripts](scripts/) | Công cụ build Flutter Web và Android |
| [backend/test](backend/test/) | Kiểm thử backend, MySQL cô lập và máy chủ cho kiểm thử trình duyệt |
| [docker](docker/) · [render.yaml](render.yaml) | Hướng dẫn Docker Compose cho MySQL kiểm thử và cấu hình triển khai API trên Render |
| [docs](docs/) | Hình minh họa, sơ đồ dữ liệu và tài liệu kỹ thuật |
| [showcase](showcase/) · [setup/demo](setup/demo/) | Môi trường trình diễn, dữ liệu mẫu và kịch bản theo vai trò |
| [.github/workflows](.github/workflows/) | Quy trình kiểm thử tự động trên GitHub |

<a id="du-lieu"></a>

## 🗄️ Mô hình dữ liệu

Sơ đồ mức quan niệm trình bày **24 thực thể cốt lõi và 42 mối kết hợp**. Theo [bộ migration](backend/migrations/) từ `001` đến `023`, lược đồ vật lý đầy đủ dự kiến có **81 bảng nghiệp vụ và 1 bảng lịch sử migration** (`schema_migrations`). Các bảng chi tiết như tồn kho sản phẩm và mã liên kết đơn được quản lý trong lược đồ vật lý.

[![Sơ đồ 24 thực thể cốt lõi của Nếp](docs/images/cdm.png)](docs/cdm.pdf)

[Xem PDF khổ A3](docs/cdm.pdf) · [Mở ảnh độ phân giải cao](docs/images/cdm.png)

<details>
<summary><strong>🔎 Tra cứu 24 thực thể theo sáu nhóm</strong></summary>

| Nhóm | Thực thể |
| --- | --- |
| Hộ dân, điểm phục vụ và danh mục | `households`, `places`, `rooms`, `local_products`, `categories`, `services` |
| Lịch, phương thức bán và nguồn lực | `service_slots`, `service_offers`, `resources`, `availability_blocks` |
| Tài khoản và đặt chỗ | `users`, `bookings`, `reservation_sets`, `booking_items` |
| Thanh toán | `payment_claims`, `payment_intents`, `payment_receipts` |
| Tài chính, quyết toán và chi trả | `finance_books`, `finance_journal`, `finance_settlements`, `finance_outbound_orders`, `finance_outbound_lines` |
| Đánh giá và phản ánh | `reviews`, `complaints` |

</details>

<a id="cai-dat"></a>

## 🚀 Cài đặt và chạy trên Windows

Cần Git, Node.js **22.12 trở lên**, npm **10 trở lên**, MySQL **8.4**, Flutter SDK đi kèm Dart **`^3.13.5`** và Chrome. Các lệnh dưới đây dùng PowerShell tại thư mục gốc của kho mã. Đảm bảo có thể gọi `flutter.bat` từ terminal.

Khi tải mã nguồn lần đầu, dùng địa chỉ kho đồ án và chuyển vào thư mục vừa tải.

```powershell
git clone https://github.com/caoachau/cn-da22tta-caominhchau-qlgtdl.git
Set-Location cn-da22tta-caominhchau-qlgtdl
```

Nếu đã có database và cấu hình đang sử dụng, giữ nguyên các tệp `.env`, kiểm tra kết nối ở bước 3 rồi chuyển đến bước 5.

### 1. Cài thư viện và tạo tệp cấu hình

```powershell
npm.cmd ci
if (!(Test-Path backend/.env)) {
    Copy-Item backend/.env.example backend/.env
}
if (!(Test-Path frontend/admin-web/.env)) {
    Copy-Item frontend/admin-web/.env.example frontend/admin-web/.env
}

foreach ($app in 'tourism_ui', 'flutter_khach', 'flutter_ho') {
    Push-Location "frontend/mobile-app/$app"
    flutter.bat pub get
    Pop-Location
}
```

### 2. Kết nối MySQL cục bộ

Trong [backend/.env.example](backend/.env.example), cấu hình mặc định dành cho MySQL từ xa có TLS. Khi dùng MySQL trên cùng máy, sửa **các dòng tương ứng** trong `backend/.env`. Ví dụ dưới đây dùng cổng `3307` và một cơ sở dữ liệu phát triển riêng tên `nep_dev`.

```dotenv
NODE_ENV=development
PORT=5000
API_BIND_HOST=127.0.0.1
API_DOCS_ENABLED=true
CORS_ORIGIN=http://127.0.0.1:5005,http://127.0.0.1:5177,http://127.0.0.1:5173
DB_LOCAL_MODE=true
DATABASE_URL=mysql://USER:PASSWORD@127.0.0.1:3307/nep_dev
DB_EXPECTED_DATABASE=nep_dev
JWT_SECRET=
```

- Thay `USER`, `PASSWORD` và cổng bằng thông tin MySQL của máy. Mã hóa URL các ký tự đặc biệt trong tên đăng nhập và mật khẩu. Chế độ local yêu cầu địa chỉ `127.0.0.1`.
- Với bản cài mới, chạy lệnh dưới đây rồi dán kết quả vào `JWT_SECRET`. Giữ nguyên khóa đang dùng nếu đã có cấu hình.
- Giữ `VITE_API_BASE_URL=/api/v1` trong `frontend/admin-web/.env`. Vite chuyển tiếp `/api` đến backend cổng 5000.
- Để chạy luồng thanh toán với hộ, bỏ trống hoặc bỏ khai báo `NEP_PAYMENT_MODE`. Không cần tài khoản SePay cho luồng này.

```powershell
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

### 3. Kiểm tra và khởi tạo cơ sở dữ liệu

Bật dịch vụ MySQL rồi xem kế hoạch migration. Lệnh này chỉ đọc trạng thái hiện tại.

```powershell
npm.cmd run db:migrate:plan --workspace backend
```

Kiểm tra `host`, `port`, `database`, `exists`, `pending` và `planChecksum`. Nếu `pending` rỗng, chuyển thẳng đến bước xác minh bên dưới.

<details>
<summary><strong>Chỉ khi cài mới trên MySQL local và chưa có database nep_dev</strong></summary>

Chỉ tiếp tục khi kết quả cho thấy `host=127.0.0.1`, đúng cổng local, `database=nep_dev` và `exists=false`. Tài khoản chạy migration cần quyền tạo schema, tạo và đổi tên bảng, khóa bảng và ghi dữ liệu. Migration 002 tạo thêm schema trung gian và dự phòng.

```powershell
$checksum = Read-Host 'Dán planChecksum từ kết quả vừa kiểm tra'
npm.cmd run db:migrate --workspace backend -- --create-database --maintenance-confirmed --confirm-host 127.0.0.1 --confirm-database nep_dev --confirm-plan $checksum
```

</details>

> Nếu database đã tồn tại và còn migration chờ áp dụng, hãy sao lưu, kiểm tra lịch sử và lập kế hoạch nâng cấp riêng theo [công cụ migration](backend/scripts/migrate.js). Không dùng lệnh khởi tạo mới cho dữ liệu đang vận hành.

Xác minh cấu trúc và kết nối trước khi chạy API.

```powershell
npm.cmd run db:migrate:verify --workspace backend
npm.cmd run db:check --workspace backend
```

### 4. Chuẩn bị tài khoản và nội dung

Khách có thể đăng ký trên ứng dụng. Người muốn cung cấp dịch vụ gửi hồ sơ hộ dân để quản trị viên xét duyệt. Database mới cần có danh mục, hồ sơ hộ, nội dung công khai và lịch mở bán để khách có thể đặt như trong ảnh minh họa.

<details>
<summary><strong>Tạo quản trị viên đầu tiên trên database phát triển</strong></summary>

Tạm khai báo `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_NAME` và `ADMIN_BOOTSTRAP_PASSWORD` trong `backend/.env`. Dùng email chưa đăng ký và mật khẩu từ 15 đến 128 ký tự. Với database `nep_dev`, chạy lệnh sau rồi xóa ba biến tạm khỏi tệp.

```powershell
npm.cmd run auth:create-admin --workspace backend -- --apply --confirm-database=nep_dev
```

[Công cụ tạo Admin](backend/scripts/create-admin.js) chỉ tạo tài khoản mới. Tài khoản trùng email sẽ bị từ chối.

</details>

### 5. Khởi động API và ba giao diện

Build hai ứng dụng Flutter Web một lần từ thư mục gốc. Chạy lại lệnh này sau khi sửa mã Flutter hoặc thay đổi địa chỉ API.

```powershell
npm.cmd run build:mobile
```

Mỗi khối lệnh dưới đây chạy trong một terminal riêng tại thư mục gốc. Mở đúng địa chỉ ghi bên cạnh tên ứng dụng để khớp `CORS_ORIGIN`.

**⚙️ Backend** · [Kiểm tra kết nối MySQL](http://127.0.0.1:5000/api/ready)

```powershell
npm.cmd run dev:backend
```

Chờ `GET /api/ready` trả về `data.status = "ready"` trước khi đăng nhập.

**🧭 Khách du lịch** · [http://127.0.0.1:5005/mobile/](http://127.0.0.1:5005/mobile/)

```powershell
.\node_modules\.bin\vite.cmd preview --host 127.0.0.1 --port 5005 --strictPort --base /mobile/ --outDir frontend/mobile-app/flutter_khach/build/web
```

**🏡 Hộ dân** · [http://127.0.0.1:5177/](http://127.0.0.1:5177/)

```powershell
.\node_modules\.bin\vite.cmd preview --host 127.0.0.1 --port 5177 --strictPort --outDir frontend/mobile-app/flutter_ho/build/web
```

**🖥️ Quản trị** · [http://127.0.0.1:5173/](http://127.0.0.1:5173/)

```powershell
npm.cmd run dev --workspace frontend/admin-web -- --host 127.0.0.1 --port 5173 --strictPort
```

<details>
<summary><strong>🛠️ Chẩn đoán lỗi khởi động</strong></summary>

| Hiện tượng | Việc cần kiểm tra |
| --- | --- |
| Backend báo `ECONNREFUSED` | Kiểm tra dịch vụ MySQL và cổng trong `DATABASE_URL`. Chạy lại `db:check` trước khi mở các giao diện. |
| Trang Khách trống hoặc thiếu tệp JS | Đối chiếu đường dẫn `/mobile/` với `--base /mobile/` và kiểm tra đã build thành công. |
| Ứng dụng báo không kết nối được máy chủ | Kiểm tra `/api/ready`, địa chỉ API lúc build và nguồn truy cập trong `CORS_ORIGIN`. `localhost` và `127.0.0.1` là hai nguồn khác nhau. |
| Vite báo cổng đang được sử dụng | Xem tiến trình đang nghe bằng `Get-NetTCPConnection -State Listen -LocalPort 5000,5005,5177,5173` trước khi chạy thêm bản khác. |

</details>

<details>
<summary><strong>💳 VietQR và SePay khi vận hành</strong></summary>

Máy chủ chính chỉ bật luồng thanh toán qua nền tảng khi có cấu hình SePay Production hợp lệ. Script `start:sepay-production` của backend đọc thêm `.cache/sepay-production/production.env` tại thư mục gốc. Tệp này nằm ngoài Git.

Chỉ trên máy đã được cấu hình để nhận tiền thật, dùng `npm.cmd run start:sepay-production --workspace backend` thay cho `npm.cmd run dev:backend`. Hai lệnh cùng sử dụng cổng 5000. Giữ khóa xác thực, thông tin ngân hàng và bản sao lưu ngoài kho mã.

- Dùng `NEP_PAYMENT_MODE=SEPAY_PRODUCTION` và `SEPAY_SYNC_MODE=POLLING`. Backend cần `SEPAY_API_TOKEN`, `SEPAY_BANK_ACCOUNT_ID` (UUID SePay), `SEPAY_EXPECTED_ACCOUNT_NUMBER`, `SEPAY_EXPECTED_ACCOUNT_HOLDER` và `SEPAY_FULFILLMENT_SECRET` (64 ký tự hex).
- VietQR yêu cầu số tiền dương, đồng bộ tài khoản hoạt động, chính sách tài chính và chính sách phục vụ có hiệu lực. Nếu chưa đáp ứng, khách có thể chọn thanh toán với hộ cho lịch đủ điều kiện.
- Polling cho phép backend chủ động tra cứu giao dịch. Webhook cần thêm `SEPAY_WEBHOOK_KEY` và URL công khai trỏ tới `POST /api/v1/payments/sepay/webhook`. Chỉ chạy localhost chưa đủ để SePay gọi vào.
- Sandbox sử dụng máy chủ kiểm thử cô lập. Không dùng cấu hình Production để chạy thử.

Xem [khởi tạo máy chủ](backend/src/server.js), [cấu hình đồng bộ](backend/src/finance/sepay-polling.js) và [xử lý lệnh chi](backend/src/finance/outbound-orders.js).

</details>

<a id="api"></a>

## 🔌 Tra cứu REST API

Sau khi bật backend, mở [Swagger UI](http://127.0.0.1:5000/api/docs/) hoặc [OpenAPI JSON](http://127.0.0.1:5000/api/openapi.json). Các đường dẫn nghiệp vụ dưới đây dùng tiền tố `/api/v1`.

| Phương thức và đường dẫn | Mục đích |
| --- | --- |
| `POST /auth/login` | Đăng nhập |
| `GET /public/services` | Tra cứu dịch vụ công khai |
| `GET /public/services/{serviceId}/slots` | Xem khung giờ của dịch vụ |
| `POST /households/me/calendar/slots` | Hộ mở buổi phục vụ |
| `POST /bookings/quote` → `POST /bookings` | Kiểm tra báo giá và tạo đơn dịch vụ |
| `POST /bookings/products` | Đặt mua sản phẩm để nhận tại hộ |
| `POST /households/me/bookings/offline` | Hộ ghi đơn trực tiếp |
| `POST /bookings/receive-order` | Khách nhận đơn từ hộ |
| `POST /bookings/{bookingId}/payment-attempts` | Khởi tạo lần thanh toán khi module tài chính được bật |
| `GET /admin/bookings` | Quản trị viên tra cứu đơn |

[Ảnh Swagger UI](docs/images/swagger.png) · [Đặc tả API](backend/API.md) · [Lịch phục vụ](backend/CALENDAR.md) · [Đặt chỗ](backend/BOOKINGS.md) · [Quản lý hình ảnh](backend/CONTENT.md)

<a id="kiem-thu"></a>

## 🧪 Kiểm thử

Kết quả chạy cục bộ ngày **30/12/2026** với Node.js 22.14.0, npm 10.9.2, Flutter 3.47.7 và Dart 3.13.5.

| Thành phần | Lệnh | Đạt / đã chạy |
| --- | --- | ---: |
| Backend, kiểm thử đơn vị và HTTP | `npm.cmd test` | 162/162 |
| Website quản trị | `npm.cmd run test --workspace frontend/admin-web` | 17/17 |
| Thư viện Flutter dùng chung | `flutter.bat test` trong `frontend/mobile-app/tourism_ui` | 175/175 |
| Ứng dụng Khách | `flutter.bat test` trong `frontend/mobile-app/flutter_khach` | 2/2 |
| Ứng dụng Hộ dân | `flutter.bat test` trong `frontend/mobile-app/flutter_ho` | 2/2 |
| **Tổng** | | ✅ **358/358** |

Các kết quả này chỉ bao gồm năm bộ kiểm thử trên. Kiểm thử MySQL, hành trình trình duyệt, webhook công khai và giao dịch ngân hàng thực tế cần được xác minh riêng.

<details>
<summary><strong>🧰 Chạy kiểm thử tích hợp và Playwright</strong></summary>

Cần Docker Compose và Chrome. Bộ kiểm thử dùng MySQL riêng trên `127.0.0.1:33307` theo [cấu hình Docker](backend/test/docker-compose.yml). Không trỏ `TEST_DATABASE_URL` đến database nghiệp vụ.

```powershell
npm.cmd run test:db:up
npm.cmd run test:integration
```

Nếu chạy Playwright, giải phóng hai cổng 5005 và 5177 đang dùng cho Flutter. Theo [cấu hình kiểm thử](backend/test/support/ui-addresses.js), Playwright dùng hai cổng này cho máy chủ kiểm thử và website quản trị. Ví dụ chạy riêng kịch bản quản trị khi chưa build Flutter cho kiểm thử.

```powershell
npm.cmd run test:e2e --workspace frontend/admin-web -- workflows.spec.js
```

Sau khi kiểm thử xong, chạy `npm.cmd run test:db:down` để dừng và xóa volume của MySQL kiểm thử. Xem [hướng dẫn kiểm thử](backend/test/README.md) để chuẩn bị bản Flutter Web cho các kịch bản liên vai.

</details>

---

<div align="center">

[↑ Về đầu trang](#dau-trang) &nbsp; · &nbsp; [📚 Hồ sơ đồ án](#ho-so) &nbsp; · &nbsp; [💻 Mã nguồn](scr/)

© Cao Á Châu · Đồ án chuyên ngành · Đại học Trà Vinh

Kho mã hiện chưa công bố giấy phép phân phối mã nguồn.

</div>
