export const guests = [
  ['minhanh','Nguyễn Minh Anh'], ['quochuy','Trần Quốc Huy'], ['hoangnam','Lê Hoàng Nam'],
  ['ngocha','Phạm Ngọc Hà'], ['thaovy','Nguyễn Thảo Vy'], ['minhtuan','Võ Minh Tuấn'],
  ['thanhmai','Trần Thanh Mai'], ['giabao','Lê Gia Bảo'],
];

export const households = [
  {key:'co-sau', name:'Nhà vườn Cô Sáu', area:'Khu vực Cồn Chim, Trà Vinh', photos:[2,158,93],
    story:'Vào buổi trưa, cả nhà dọn mâm dưới mái hiên, cùng cá kho, canh chua và rau theo mùa. Buổi chiều có một vòng dạo vườn ngắn để khách làm quen với những loại cây thường gặp ở vùng nước lợ.',
    places:[['hien-sau','Hiên bếp nhà Cô Sáu',159,'Bàn ăn đặt dưới mái hiên. Nhóm có trẻ nhỏ có thể nhắn trước để hộ kê chỗ ngồi sát lối đi.'],
      ['vuon-sau','Lối vườn ven rạch',158,'Lối đi hẹp và có thể trơn sau mưa. Nhóm tập trung ở đầu lối để người nhà hướng dẫn.']]},
  {key:'ut-huong', name:'Bếp quê Út Hương', area:'Vùng Trà Cuôn, Trà Vinh', photos:[151,74,100],
    story:'Út Hương chuẩn bị mỗi buổi một mẻ bánh. Khách có thể ngồi xem làm lá và buộc lạt, rồi dùng bữa gọi món với những món dễ chia cho cả nhà.',
    places:[['bep-huong','Gian bếp Út Hương',155,'Hộ dành một bàn cho nhóm gọi món và gian bên cạnh cho nhóm làm bánh. Báo trước nếu có món cần kiêng.']]},
  {key:'ben-song', name:'Nhà nghỉ Bên Dòng Sông', area:'Vùng ven sông Cổ Chiên, Trà Vinh', photos:[5,4,164],
    story:'Gian nghỉ phù hợp với nhóm muốn ở lại một hoặc hai đêm và dành thời gian nghe chuyện bến nước. Gia đình chuẩn bị phòng từ đầu giờ chiều và phục vụ bữa tối theo số khách đã báo.',
    places:[['nghi-song','Hiên nhận phòng Bên Dòng Sông',164,'Nhận phòng từ 14 giờ. Khách có thể gửi hành lý tại mái hiên sau khi báo giờ đến.'],
      ['ben-nho','Sân nhìn ra bến nhỏ',3,'Sân có bóng mát vào cuối buổi chiều. Khách nghỉ tại nhà có thể hẹn trước buổi nghe chuyện ven sông.']]},
  {key:'ba-lanh', name:'Vườn sinh thái Ba Lành', area:'Vùng Càng Long, Trà Vinh', photos:[6,157,25],
    story:'Ba Lành chuẩn bị xe cho những nhóm muốn đi chậm trên đường làng. Khách có thể chọn đạp xe cùng người dẫn hoặc thuê xe theo giờ, sau đó nghỉ dưới tán cây và uống nước.',
    places:[['san-xe','Sân nhận xe Ba Lành',157,'Khách thử phanh và chỉnh yên trước khi rời sân. Khi mưa lớn, hộ sẽ trao đổi điều kiện đi an toàn.']]},
  {key:'muoi-tham', name:'Góc quê Mười Thắm', area:'Vùng nghề đan dệt Trà Vinh', photos:[103,108,8],
    story:'Mười Thắm để sẵn một khay sợi và vài tấm lót để khách xem cách đan. Một buổi ngắn đủ để thử đan một đoạn nhỏ, nhận ra sự khác nhau giữa vật liệu và hỏi chuyện người làm nghề.',
    places:[['gian-dan','Gian đan sợi Mười Thắm',108,'Các nhóm ngồi quanh bàn để xem sợi và cách vào khung. Hộ phát dụng cụ theo số người đã hẹn.']]},
  {key:'nam-phuc', name:'Nhà vườn Năm Phúc', area:'Vùng vườn ven sông Trà Vinh', photos:[25,158,5],
    story:'Năm Phúc chuẩn bị bữa trưa từ nguyên liệu theo mùa. Sau bữa ăn, khách có thể hỏi về cây trong vườn hoặc chọn một buổi gói bánh cùng gia đình.',
    places:[['ban-vuon','Bàn ăn dưới tán cây',25,'Bàn được bố trí dưới mái che khi trời mưa. Nhóm đông nên ghi rõ số trẻ em lúc đặt.'],
      ['nghi-vuon','Nhà nghỉ đầu vườn',168,'Khách nhận phòng ở sân nhỏ cạnh lối vườn. Hộ dọn phòng trước 14 giờ và nhận lại chìa khóa trước 12 giờ.']]},
];

export const categories = [
  ['SERVICE','CUISINE','Ăn uống và ẩm thực'], ['SERVICE','GARDEN_TOUR','Tham quan vườn'],
  ['SERVICE','LOCAL_LIFE','Đời sống làng quê'], ['SERVICE','FOOD_WORKSHOP','Làm bánh và ẩm thực'],
  ['SERVICE','VILLAGE_CYCLING','Đạp xe khám phá'], ['SERVICE','CRAFT_WORKSHOP','Trải nghiệm thủ công'],
  ['SERVICE','EQUIPMENT_RENTAL','Thuê phương tiện và dụng cụ'],
  ['PRODUCT','LOCAL_FOOD','Bánh và đặc sản'], ['PRODUCT','ORCHARD_PRODUCE','Sản vật nhà vườn'],
  ['PRODUCT','LOCAL_HANDICRAFT','Đồ thủ công'],
];

const dishes = [
  ['Cá kho tộ',120000,129,'Kho lửa nhỏ đến khi nước sánh, dùng với cơm nóng.'],
  ['Canh chua cá lóc',80000,59,'Nấu cùng me và rau chua theo ngày.'],
  ['Gỏi cuốn tôm',55000,147,'Cuốn cùng rau thơm và bún, ăn với nước chấm riêng.'],
  ['Gỏi cuốn chay',45000,148,'Rau, bún và đậu hũ cuốn bánh tráng.'],
  ['Xôi chiên',45000,66,'Xôi ép mỏng, chiên giòn ngay trước khi dọn.'],
  ['Xôi gà',60000,65,'Xôi nếp mềm ăn cùng gà và hành phi.'],
  ['Bánh tét nếp',55000,68,'Bánh lá chuối cắt khoanh, dùng nóng hoặc nguội.'],
  ['Bánh tét chuối',45000,70,'Nếp bọc chuối, thơm mùi lá khi cắt khoanh.'],
  ['Cơm rang',65000,64,'Cơm rang tơi, có trứng và rau củ.'],
  ['Cơm tấm sườn',85000,139,'Sườn ướp và nướng, dùng cùng cơm tấm.'],
  ['Bò kho',90000,46,'Bò nấu mềm với cà rốt và gia vị thơm.'],
];
export const services = [
  ['com-sau','hien-sau','CUISINE','Mâm cơm quê nhà Cô Sáu',155,165000,90,10,'Mâm cơm có cá kho, canh chua và rau từ bếp. Gia đình chuẩn bị món theo mùa và ghi nhận món kiêng trước buổi ăn.'],
  ['mon-sau','hien-sau','CUISINE','Gọi món dưới mái hiên',129,0,90,12,'Chọn món theo phần để chia trong nhóm. Hộ dọn món nóng theo thứ tự lên bếp.',[0,1,2,3,6,8]],
  ['dao-vuon','vuon-sau','GARDEN_TOUR','Dạo vườn và chuyện cây vùng nước lợ',158,95000,75,8,'Cùng người nhà đi quanh vườn, xem cách chọn giống cây và nghỉ chân bên lối rạch. Mang giày dễ đi.'],
  ['tra-vuon','vuon-sau','LOCAL_LIFE','Buổi chiều nghe chuyện vườn',159,75000,60,8,'Ngồi dưới mái che, xem dụng cụ làm vườn và nghe kể về những công việc theo mùa ở vùng sông nước.'],
  ['mon-huong','bep-huong','CUISINE','Món quê bếp Út Hương',151,0,90,12,'Bàn ăn gọi món phù hợp với gia đình muốn chọn phần riêng cho người lớn và trẻ nhỏ.',[1,2,4,5,6,7,10]],
  ['banh-huong','bep-huong','FOOD_WORKSHOP','Cùng Út Hương gói bánh tét',74,145000,100,8,'Khách lau lá, xếp nếp và buộc một đòn bánh dưới sự hướng dẫn của gia đình. Bánh đã nấu dùng thử tại bàn.'],
  ['com-song','ben-nho','CUISINE','Bữa cơm tối bên sông',155,145000,90,10,'Bữa tối có cơm, món mặn và món canh. Hộ dọn theo số người đã được xác nhận để giữ món ấm.'],
  ['chuyen-song','ben-nho','LOCAL_LIFE','Chuyện bến nước cuối ngày',3,85000,60,10,'Cùng nhìn mực nước và nghe kể về việc qua sông, chở trái cây và giữ đường bến sạch. Hoạt động diễn ra trên bờ.'],
  ['dap-xe','san-xe','VILLAGE_CYCLING','Đạp xe qua đường làng',157,135000,120,6,'Đi theo người dẫn, dừng ở đoạn đường thoáng để xem ruộng và vườn. Giá gồm xe và hướng dẫn.'],
  ['vuon-lanh','san-xe','GARDEN_TOUR','Nhặt lá và nhận diện cây vườn',25,85000,75,10,'Chọn vài mẫu lá lành đã rụng để so sánh hình dáng. Hộ chuẩn bị giấy ghi chú và chỉ lối đi trong vườn.'],
  ['thue-xe','san-xe','EQUIPMENT_RENTAL','Thuê xe đạp đường làng',157,35000,60,6,'Nhận xe tại sân, kiểm tra phanh và trả xe đúng giờ. Giá tính theo xe cho từng giờ.','xe'],
  ['thue-ro','gian-dan','EQUIPMENT_RENTAL','Mượn bộ dụng cụ đan sợi',103,45000,60,6,'Mỗi bộ có khung nhỏ và dụng cụ hỗ trợ đan. Hộ kiểm kê khi giao và khi nhận lại.','bộ'],
  ['dan-tham','gian-dan','CRAFT_WORKSHOP','Thử đan một tấm lót ly',103,130000,90,6,'Chọn sợi, tập đặt hàng đầu tiên và hoàn thiện một miếng lót nhỏ để mang về.'],
  ['chuyen-soi','gian-dan','CRAFT_WORKSHOP','Nghe chuyện nghề bên khung dệt',102,95000,60,8,'Xem mẫu sợi và tìm hiểu các công đoạn từ làm sạch vật liệu tới hoàn thiện miệng giỏ.'],
  ['com-phuc','ban-vuon','CUISINE','Bữa trưa theo mùa nhà Năm Phúc',155,155000,90,12,'Bữa trưa chuẩn bị theo mùa với cơm, canh và món mặn. Báo trước số khách và lưu ý dị ứng.'],
  ['mon-phuc','ban-vuon','CUISINE','Gọi món ở bàn vườn',55,0,90,10,'Thực đơn theo phần dành cho nhóm muốn đặt trước món canh, món kho hoặc món nhẹ.',[0,1,3,5,7,8]],
  ['mon-tham','gian-dan','CUISINE','Bữa nhẹ trong gian đan',147,0,60,8,'Mời khách chọn bữa nhẹ trước hoặc sau buổi làm quen với sợi. Có lựa chọn bánh và món chay.',[2,3,4,5,6,7]],
  ['banh-phuc','ban-vuon','FOOD_WORKSHOP','Gói bánh chuối bằng lá vườn',70,115000,75,8,'Tập chia nếp và đặt chuối vào lớp lá, rồi xem hộ buộc lạt và sắp bánh vào nồi.'],
  ['thue-gio','nghi-vuon','EQUIPMENT_RENTAL','Thuê bộ giỏ và dụng cụ hái trái',108,40000,60,6,'Mỗi bộ gồm giỏ có quai và dụng cụ do hộ giao tận tay. Chỉ dùng tại khu vực được hướng dẫn.','bộ'],
].map(([key,place,category,title,photo,price,minutes,capacity,body,option])=>({
  key,place,category,title,photo,price,minutes,capacity,body,
  ...(Array.isArray(option)?{menu:option.map(index=>dishes[index])}:typeof option==='string'?{unit:option}:{}),
}));

export const rooms = [
  ['phong-hien','nghi-song','Phòng đôi Mái Hiên',165,420000,2,'Một giường đôi cạnh cửa sổ, phù hợp với hai khách muốn nghỉ sau buổi dạo bến.'],
  ['phong-song','nghi-song','Phòng gia đình Bên Sông',166,690000,4,'Hai chỗ ngủ bố trí cho gia đình. Lối vào gần hiên đón, thuận tiện gửi đồ lúc đến.'],
  ['phong-nang','nghi-song','Phòng đôi Vạt Nắng',167,470000,2,'Phòng nhỏ có ánh sáng buổi sáng, có bàn để đồ và góc ngồi cạnh cửa.'],
  ['phong-vuon','nghi-vuon','Phòng đôi Đầu Vườn',168,450000,2,'Gian đôi hướng về lối vườn, có chỗ treo áo và để giày ngay lối vào.'],
  ['phong-tre','nghi-vuon','Phòng Gia Đình Hàng Tre',127,650000,4,'Gian rộng dành cho gia đình, có chỗ đặt đồ cạnh cửa và lối xuống sân chung.'],
  ['phong-yen','nghi-vuon','Phòng đôi Hiên Yên',44,390000,2,'Gian nghỉ hai người ở cuối hiên, bố trí đơn giản cho khách thích không gian yên tĩnh.'],
];

export const products = [
  ['nep-sau','hien-sau','LOCAL_FOOD','Bánh tét nếp lá chuối',68,95000,'đòn','Nếp gói lá chuối, cắt thành khoanh khi dùng. Hỏi hộ ngày làm bánh trước khi ghé.'],
  ['banh-huong','bep-huong','LOCAL_FOOD','Bánh tét đậu xanh',69,110000,'đòn','Nhân đậu xanh ở giữa lớp nếp mềm. Hộ nhận hỏi trước để chuẩn bị mẻ bánh phù hợp.'],
  ['chuoi-huong','bep-huong','LOCAL_FOOD','Bánh tét chuối Út Hương',70,85000,'đòn','Nhân chuối có vị ngọt tự nhiên, bọc nếp và lá chuối. Có thể hỏi hộ về kích cỡ đòn.'],
  ['banh-song','ben-nho','LOCAL_FOOD','Bánh tét nếp hạt tiêu',71,95000,'đòn','Bánh nếp có chút tiêu thơm ở phần nhân. Thích hợp dùng cùng dưa món trong bữa gia đình.'],
  ['banh-lanh','san-xe','LOCAL_FOOD','Bánh tét gói lạt',74,105000,'đòn','Đòn bánh buộc lạt thành từng vòng. Hộ cho khách xem bánh trước khi thống nhất số lượng.'],
  ['banh-phuc','ban-vuon','LOCAL_FOOD','Bánh tét nếp Nhà vườn Năm Phúc',75,100000,'đòn','Nếp được ngâm kỹ rồi gói với lá vườn. Mỗi ngày làm bánh có số lượng khác nhau.'],
  ['banh-vuon','ban-vuon','LOCAL_FOOD','Bánh tét khoanh dùng tại vườn',76,35000,'phần','Bánh cắt khoanh vừa ăn và để riêng từng phần. Hỏi hộ nếu muốn lấy nguyên đòn.'],
  ['gio-tham','gian-dan','LOCAL_HANDICRAFT','Giỏ đan sợi tay cầm',108,140000,'chiếc','Giỏ đan dùng để đựng đồ nhẹ. Gặp hộ để xem cỡ và màu sợi của giỏ đang có.'],
  ['chieu-tham','gian-dan','LOCAL_HANDICRAFT','Chiếu sợi dệt tay',103,0,'tấm','Mặt chiếu được dệt từng hàng. Hộ trao đổi kích cỡ, hoa văn và thời gian hoàn thành khi khách hỏi.'],
  ['mit-phuc','ban-vuon','ORCHARD_PRODUCE','Trái vườn theo mùa',null,0,'giỏ','Giỏ trái thay đổi theo vụ. Hỏi hộ loại đang có và ngày nhận tại bàn vườn.'],
  ['dua-lanh','san-xe','ORCHARD_PRODUCE','Dừa tươi dùng tại vườn',null,25000,'trái','Dừa dùng tại chỗ hoặc nhận ở sân. Số lượng phụ thuộc ngày hái và thời tiết.'],
  ['mat-sau','hien-sau','ORCHARD_PRODUCE','Mật ong nhà vườn',null,0,'chai','Hộ giới thiệu mật ong theo từng đợt. Hỏi trước về dung tích chai và thời điểm có hàng.'],
];

export const articles = [
  ['cau-chuyen-vuon','co-sau','Một buổi đi chậm trong vườn',2,'Qua những lối nhỏ ven rạch, khách có thể quan sát màu nước, lá cây và cách các gia đình sắp xếp khoảng sân để làm việc. Sau mưa, nên hỏi lối dễ đi và chừa thời gian ngồi nghỉ thay vì ghép quá nhiều hoạt động trong một buổi.'],
  ['la-va-lat','ut-huong','Từ lá chuối đến đòn bánh tét',74,'Lá được lau sạch và xếp chồng để ôm lấy lớp nếp. Lạt ngoài giúp đòn bánh giữ dáng khi nấu. Người học có thể bắt đầu bằng việc quan sát một lần gói trọn đòn rồi thử buộc một vòng.'],
  ['doc-bo-song','ben-song','Chuyện người và bến nước',3,'Đứng trên bờ, khách có thể nhận ra cách cư dân chọn điểm đặt bến và điều chỉnh giờ đi theo mực nước. Hỏi người dẫn về chỗ đứng an toàn và xin phép trước khi chụp người hoặc hàng hóa trên bến.'],
  ['dap-xe-cham','ba-lanh','Chuẩn bị cho một vòng xe qua đường làng',157,'Hãy thử phanh và chỉnh yên trước khi đi. Một chuyến ngắn vẫn đủ để nhìn thấy vườn, ruộng và hàng cây nếu đi theo nhóm nhỏ, dừng ở chỗ rộng và nhường đường cho người địa phương.'],
  ['mot-hang-soi','muoi-tham','Nhìn một hàng sợi làm quen với khung dệt',103,'Khi một hàng sợi được đưa qua khung, độ căng của tay quyết định bề mặt dệt. Bắt đầu từ một đoạn ngắn giúp khách hiểu vì sao người thợ phải chọn sợi và điều chỉnh lực đều tay.'],
];
