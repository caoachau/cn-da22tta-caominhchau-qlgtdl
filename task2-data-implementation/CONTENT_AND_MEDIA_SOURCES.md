# Nội dung và nguồn Task 2

Ngày đối chiếu theo máy thử là **16/12/2026**, giờ Việt Nam. Bộ nội dung lưu ở [data-prepared.json](data-prepared.json). Ảnh và quyền sử dụng theo từng tệp ở [media-manifest.json](media-manifest.json).

| Nguồn | Phạm vi đã đối chiếu | Bài |
|---|---|---|
| [Cổng Vĩnh Long, Điểm du lịch cộng đồng Cồn Chim](https://vinhlong.gov.vn/Portals/0/Documents/DiaDanh/PDF/%C4%90i%E1%BB%83m%20du%20l%E1%BB%8Bch%20c%E1%BB%99ng%20%C4%91%E1%BB%93ng%20C%E1%BB%93n%20Chim.pdf?ver=Wp94V--WSVQI77b1a7UBEQ%3D%3D#page=1) | Cồn trên sông Cổ Chiên, bối cảnh sinh kế lúa và tôm, gắn sinh kế với đón khách | AR01, AR02, AR09 |
| [Cục Du lịch Quốc gia, đặc sản và quà tặng](https://nongthon.vietnamtourism.gov.vn/10-new-asian-records-for-vietnamese-cuisine-and-specialty-gifts/?lang=en) · [HĐND Vĩnh Long, xã Vinh Kim](https://hdnd.vinhlong.gov.vn/Default.aspx?ID=281452&tabid=12746) | Bánh tét Trà Cuôn, nguyên liệu khái quát, lá chuối gói đòn và liên hệ vùng nghề | AR03, AR04, AR16 |
| [Trường Chính trị Phạm Hùng, xã Nhị Long](https://tctph.vinhlong.gov.vn/node/277) · [Sở VHTTDL Vĩnh Long, tin du lịch](https://svhttdl.vinhlong.gov.vn/tin-tuc/tin-tuc-su-kien/du-lich) | Cồn Hô tại Nhị Long, Cổ Chiên và bối cảnh miệt vườn | AR05, AR06 |
| [Bộ VHTTDL, Danh mục di sản](https://bvhttdl.gov.vn/van-ban-chi-tiet?vbid=121330) · [Thông tin nghề dệt chiếu Cà Hom](https://bvhttdl.gov.vn/Pages/chi-tiet.aspx?url=%2Ftra-vinh-lang-nghe-det-chieu-ca-hom-xa-ham-tan-duoc-cong-nhan-di-san-van-hoa-phi-vat-the-quoc-gia-20250411111335493.htm) | Nghề làm chiếu của người Khmer, vật liệu lác và quyết định công nhận | AR07, AR08 |
| [Cổng Vĩnh Long, danh mục địa danh](https://vinhlong.gov.vn/du-khach-old/diadanh_test) | Ba Động trong vùng ven bờ Trường Long Hòa và Duyên Hải | AR10, AR11 |
| [Kho dữ liệu Văn hóa số Quốc gia, Bảo tàng Khmer](https://dt.gov.vn/data/bao-tang-van-hoa-dan-toc-khmer-tinh-tra-vinh) · [Cơ sở dữ liệu du lịch, Chùa Âng](https://csdl.vietnamtourism.gov.vn/dest/?item=392) | Quần thể Ao Bà Om, chùa Âng, bảo tàng và mục đích tham quan, nghiên cứu | AR12, AR13 |
| [Cổng Vĩnh Long, Du lịch nông nghiệp ấp Cồn Ông](https://vinhlong.gov.vn/Portals/0/Documents/DiaDanh/PDF/Du%20l%E1%BB%8Bch%20n%C3%B4ng%20nghi%E1%BB%87p%20%E1%BA%A5p%20C%E1%BB%93n%20%C3%94ng.pdf?ver=B9Lrr6mamZsJkDeiVoAxZg%3D%3D#page=1) | Dân Thành cũ, phường Duyên Hải và ví dụ gieo hạt, trồng rau | AR14 |
| [Cơ sở dữ liệu du lịch, Chợ Lớn Trà Vinh](https://csdl.vietnamtourism.gov.vn/shop/?item=588) · [UBND phường Trà Vinh](https://travinh.vinhlong.gov.vn/gioi-thieu/gioi-thieu-tong-quan) | Chợ nằm tại khu trung tâm đô thị theo hồ sơ nguồn và bối cảnh tên phường | AR15 |

Các đoạn hướng dẫn là lời viết mới. Giờ mở cửa, lộ trình thực địa, hồ sơ hộ, giá, lịch và sức chứa của bộ demo được xử lý theo phạm vi riêng. Địa chỉ mô phỏng dùng để phân biệt hồ sơ hộ với điểm hẹn trong đơn. Tọa độ và đường dẫn bản đồ để trống. Phần nguyên liệu món ăn nằm trong mô tả offer. API addon giữ tên, giá và số lượng, thành phần thực tế cần khách hỏi hộ.

## Hình ảnh và banner

- AR10-IMG01 là ảnh thật Biển Ba Động của Baoothersks, CC BY 4.0. Bản WebP đã giảm kích thước, dung lượng 114.396 byte. [Ảnh gốc và giấy phép](https://commons.wikimedia.org/wiki/File:Bi%E1%BB%83n_Ba_%C4%90%E1%BB%99ng,_Tr%C3%A0_Vinh.jpg)
- AR12-IMG01 là ảnh thật Ao Bà Om của ASM tại Wikipedia tiếng Việt, CC BY-SA 3.0. Bản WebP đã giảm kích thước, dung lượng 228.854 byte và dùng cùng giấy phép. [Ảnh gốc và giấy phép](https://commons.wikimedia.org/wiki/File:Ao_B%C3%A0_Om,_Tr%C3%A0_Vinh.jpg)
- Hai ảnh dùng riêng cho biên tập AR10 và AR12. Đã đọc tệp, đối chiếu bối cảnh và so SHA-256 cùng dHash. Chưa upload do hợp đồng bài viết chưa nhận ảnh. Các vị trí ảnh còn lại chờ ảnh đúng chủ thể và quyền sử dụng.
- BN01 dùng ảnh cảnh quan Kênh 3 của Phuc Tran Hoang, CC BY-SA 3.0. Dùng bản JPEG 960 × 540, 201.994 byte, có ghi công trong banner. API và Flutter đã đọc ảnh trực tiếp từ HTTPS. Cảnh quan chỉ minh họa vùng Trà Vinh cũ. Thứ tự 10, đích Điểm phục vụ, hiệu lực từ 16/12 lúc 07:00 đến 27/12/2026 lúc 21:00 theo giờ Việt Nam. [Ảnh và giấy phép](https://commons.wikimedia.org/wiki/File:K%C3%AAnh_3_-_panoramio.jpg) · [Minh chứng Flutter](final-customer-banner.png)
- BN02–BN05 giữ tiêu đề, thứ tự, cửa sổ hiển thị và đích trong thiết kế. Chờ ảnh được duyệt và URL HTTPS để đưa lên. [Đối chiếu banner](validation-banners.json)

### Bộ ảnh cần chủ dự án cung cấp

| Ưu tiên | Mã | Nội dung cần có |
|---|---|---|
| Trình diễn H01 và H05 | H01-IMG01–03, H05-IMG01–03; 73 dòng mang mã hộ H01/H05 trong bảng | Avatar được đồng ý, ảnh bìa ngang, ảnh đón khách. Với từng điểm/phòng công khai, ưu tiên lối vào và một góc thấy đủ không gian đi kèm. |
| Hành trình H05 | H05-R01, H05-R02, H05-S01, H05-S03, H05-PR01 | Ảnh riêng từng phòng, bữa theo thực đơn, hoạt động ruộng, trà gạo rang. Xin xác nhận quyền dùng cả người và tài sản nhận diện được trong khung. |
| Banner | BN02-IMG01–BN05-IMG01 | Góc phòng nhà vườn, mâm cơm dưới hiên, cảnh thực hành tại vườn hoặc dệt, và bánh gói lá/đồ thủ công. Cần khung ngang và URL HTTPS ổn định. |
| Các mục công khai còn lại | Lọc các dòng BLOCKED theo nhóm | Một ảnh đúng chủ thể mỗi mục trước. Ưu tiên ảnh bìa rồi bổ sung album, kèm tên tác giả, nguồn, giấy phép và quyền crop. |

Ứng viên yêu cầu tạo ảnh để chủ dự án xem xét gồm bố cục phòng nhà vườn, mâm cơm gia đình, bàn thực hành thủ công và ảnh minh họa đặc sản. Nếu được duyệt, brief cần ghi rõ cảnh mô phỏng, hạn chế người nhận diện được, chừa khoảng đặt chữ trong khung ngang và tuyệt đối tránh lời mô tả biến ảnh thành chứng cứ của một cơ sở thật. Danh sách hiện là brief, chưa tạo ảnh. [Danh sách 285 mục](final-media-register.csv)
