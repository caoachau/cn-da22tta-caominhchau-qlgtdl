# Địa phương và kế hoạch xác minh

Tên khu vực du lịch có thể giữ “Trà Vinh”, trong khi địa chỉ hành chính sau sắp xếp dùng tỉnh Vĩnh Long và xã/phường hiện hành. Phương án mang tính đề xuất về phạm vi địa phương. Bảng kiểm theo nghị quyết và asset Flutter, khác biệt chính tả Hòa/Hoà và Hóa/Hoá được đối chiếu theo mã asset.

| Mã | Khu vực du lịch | Tên/phạm vi cũ | Địa chỉ hiện hành theo khu vực | Mã và nhãn asset | Bí danh tìm kiếm | Nguồn | Cần xác minh |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Z01 | Cồn Chim | Xã Hòa Minh, huyện Châu Thành, Trà Vinh | Xã Hòa Minh, tỉnh Vĩnh Long | 29410 · Xã Hòa Minh | Cồn Chim Trà Vinh; Cồn Chim Hòa Minh | S01, S02, S04 | Xác nhận tên ấp/chỗ đón theo người phụ trách, giờ phà và quy định quay/chụp |
| Z02 | Cồn Hô | Xã Đức Mỹ, huyện Càng Long, Trà Vinh | Xã Nhị Long, tỉnh Vĩnh Long | 29302 · Xã Nhị Long | Cồn Hô Đức Mỹ; Cồn Hô Nhị Long | S01, S02, S05, S06 | Xác minh phương thức tiếp cận và mùa trải nghiệm; không dẫn đường tới nhà dân |
| Z03 | Ao Bà Om và không gian Khmer | Phường 8, thành phố Trà Vinh (bảo tàng/khu Ao Bà Om) | Phường Nguyệt Hóa, tỉnh Vĩnh Long | 29254 · Phường Nguyệt Hoá | Ao Bà Om Trà Vinh; Chùa Âng | S01, S02, S03 | Kiểm tra quyền kể chuyện, nội quy và giờ mở cửa trực tiếp trước khi công bố |
| Z04 | Ba Động | Xã Trường Long Hòa, thị xã Duyên Hải, Trà Vinh | Phường Trường Long Hòa, tỉnh Vĩnh Long | 29516 · Phường Trường Long Hoà | Biển Ba Động; Ba Động Duyên Hải | S01, S02, S03, S07 | Kiểm tra lối tiếp cận, mùa gió, vùng được phép quay chụp; không đăng hướng dẫn tắm dựa trên demo |
| Z05 | Trà Cuôn | Khu vực Trà Cuôn, huyện Cầu Ngang, Trà Vinh | Xã Vinh Kim, tỉnh Vĩnh Long | 29431 · Xã Vinh Kim | Bánh tét Trà Cuôn; Trà Cuôn Vinh Kim | S01, S02, S05, S08 | Chốt xã cũ ở cấp từng địa chỉ dựa trên hồ sơ địa phương; cấm gán sơ đồ cho cơ sở thật |
| Z06 | Cà Hom | Xã Hàm Tân, huyện Trà Cú, Trà Vinh | Xã Hàm Giang, tỉnh Vĩnh Long | 29489 · Xã Hàm Giang | Chiếu Cà Hom; Cà Hom Hàm Giang | S01, S02, S09, S10 | Đối chiếu tên công đoạn và tiếng Khmer; xác minh đồng ý nếu chụp nghệ nhân |
| Z07 | Cồn Ông | Xã Dân Thành, thị xã Duyên Hải, Trà Vinh | Phường Duyên Hải, tỉnh Vĩnh Long | 29512 · Phường Duyên Hải | Cồn Ông Dân Thành; Cồn Ông Duyên Hải | S01, S02, S11 | Xác minh cung đường công cộng, không sử dụng nhà thật làm điểm hẹn |
| Z08 | Trung tâm Trà Vinh | Thành phố Trà Vinh cũ, chưa đối chiếu từng địa chỉ | Phường Trà Vinh, tỉnh Vĩnh Long | 29242 · Phường Trà Vinh | Trung tâm Trà Vinh; Trà Vinh cũ | S01, S02, S12 | Xác nhận tên chợ/mốc công cộng và đường tiếp cận nếu đưa vào bản phát hành |

**Địa chỉ hồ sơ và điểm hẹn** hồ sơ hộ chỉ có địa chỉ mô phỏng gắn mã hộ; điểm dùng mã riêng và trường directions mô tả hướng dẫn của kịch bản. Service liên kết điểm mặc định, slot dùng điểm hiệu lực; room dùng placeId. Tọa độ và mapUrl của hồ sơ mẫu để trống. Nguồn xác minh khu vực không chứng minh vị trí nhà hoặc tuyến đường cụ thể. Khi có dữ liệu hợp lệ, coordinates tại điểm nhận số kinh/vĩ độ, mapUrl theo URL Google Maps mà ứng dụng hỗ trợ. Bản đồ hiện điều hướng từ dữ liệu điểm, chưa tích hợp SDK/tính bán kính.

**Chính sách biên tập** lưu nguồn, ngày kiểm và phạm vi xác minh theo mã. Tên cũ dùng làm từ khóa/thuyết minh nếu được xác nhận, không thay địa chỉ hành chính ở payload. Không lấy địa chỉ trụ sở công quyền làm địa chỉ của hộ mô phỏng. Khi ảnh minh họa cần dẫn địa điểm, chỉ dùng mốc công cộng có tài liệu đối chiếu và quyền sử dụng.

[Mapping CSV](data/localities.csv) · [Danh sách nội dung cần nghiên cứu](data/source-research.csv).

## Nguồn đã đối chiếu

- S01 · Cơ sở tên cấp tỉnh sau sắp xếp · Đã đối chiếu văn bản; không dùng làm giấy phép ảnh. [Quốc hội, Nghị quyết 202/2025/QH15](https://vanban.chinhphu.vn/?classid=1&docid=213930&pageid=27160)
- S02 · Đổi tên/gộp cấp xã ở Vĩnh Long · Đã đối chiếu văn bản; dùng tên hành chính. [UBTVQH, Nghị quyết 1687/NQ-UBTVQH15](https://vanban.chinhphu.vn/?docid=214006&pageid=27160)
- S03 · Cồn Chim, Ba Động, Ao Bà Om/Bảo tàng Khmer · Nguồn chủ đề; các tuyến, giờ và quyền ảnh cần xác nhận riêng. [Cổng Vĩnh Long, địa danh](https://vinhlong.gov.vn/du-khach-old/diadanh_test)
- S04 · Cồn Chim thuộc Hòa Minh và chủ đề du lịch cộng đồng · Đã đối chiếu chủ đề; không sao chép ảnh. [Cổng Vĩnh Long, du lịch Cồn Chim](https://www.vinhlong.gov.vn/kham-pha-tinh-vinh-long?cat=4)
- S05 · Tên các đơn vị và đơn vị cũ hợp nhất · Đã đối chiếu tên cấp xã; không sử dụng địa chỉ trụ sở làm điểm. [Cổng Vĩnh Long, danh sách xã/phường](https://www.vinhlong.gov.vn/danh-sach-cac-xa-phuong)
- S06 · Cồn Hô thuộc xã Nhị Long · Đã đối chiếu chủ đề, cần kiểm tra ngày/giờ và tiếp cận. [Sở VHTTDL Vĩnh Long, Du lịch](https://svhttdl.vinhlong.gov.vn/tin-tuc/tin-tuc-su-kien/du-lich)
- S07 · Ấp Ba Động thuộc phường Trường Long Hòa · Đã đối chiếu khu vực; không gắn một bãi cụ thể làm điểm hộ. [UBND phường Trường Long Hòa](https://truonglonghoa.vinhlong.gov.vn/gioi-thieu/gioi-thieu-tong-quan)
- S08 · Trà Cuôn và xã Vinh Kim · Đã đối chiếu chủ đề; chưa dùng tên cơ sở hoặc nhãn OCOP. [Cổng Vĩnh Long, làng nghề bánh tét Trà Cuôn](https://www.vinhlong.gov.vn/kham-pha-tinh-vinh-long?cat=3)
- S09 · Xã Hàm Tân, Kim Sơn, Hàm Giang → xã Hàm Giang · Đã đối chiếu hành chính; cần đồng ý nếu chụp công đoạn/cá nhân. [UBND xã Hàm Giang](https://hamgiang.vinhlong.gov.vn/gioi-thieu/gioi-thieu-tong-quan)
- S10 · Chủ đề làng nghề dệt chiếu Cà Hom · Đã đối chiếu chủ đề; quy trình nghề cần người thực hành rà. [HĐND Vĩnh Long, tiếp xúc cử tri](https://hdnd.vinhlong.gov.vn/Default.aspx?ID=288798&tabid=12746)
- S11 · Cồn Ông, Dân Thành cũ, phường Duyên Hải mới · Đã đối chiếu khu vực; lịch phục vụ trong demo là giả lập. [Cổng Vĩnh Long, du lịch nông nghiệp ấp Cồn Ông](https://vinhlong.gov.vn/Portals/0/Documents/DiaDanh/PDF/Du%20l%E1%BB%8Bch%20n%C3%B4ng%20nghi%E1%BB%87p%20%E1%BA%A5p%20C%E1%BB%93n%20%C3%94ng.pdf?ver=B9Lrr6mamZsJkDeiVoAxZg%3D%3D)
- S12 · Tên phường Trà Vinh hiện hành, bối cảnh đô thị · Đã đối chiếu tên; không xác minh một quầy hay hộ thật. [UBND phường Trà Vinh](https://travinh.vinhlong.gov.vn/)
- S13 · Kiểm tra thông tin giấy phép từng file, ghi công và chỉnh sửa · Nguồn ảnh ứng viên; giấy phép mỗi file cần xác minh riêng. [Wikimedia Commons, quy tắc tái sử dụng](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia)
