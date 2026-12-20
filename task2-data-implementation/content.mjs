// Original Vietnamese copy. Stable codes come from the verified design.
const householdStories = [
  'Nhà Bờ Rạch đón nhóm nhỏ ở hiên ngoài, rồi dẫn khách sang sân vườn khi tới giờ hoạt động. Lưu trú là phần chính của hộ. Khách có thể ghép một đêm nghỉ với bữa sáng bánh ướt hoặc một vòng quan sát rau theo mùa. Nhịp sinh hoạt lấy cảm hứng từ vùng bãi bồi Cồn Chim.',
  'Ở Bếp Lá Non, chiếc bàn gói bánh cũng là chỗ cả nhóm gặp nhau. Hộ dành một khung chuẩn bị cho mâm cơm, một khung cho khách chọn món và một buổi ngắn để thử buộc lá. Câu chuyện của bếp gợi nhắc vùng nghề Trà Cuôn, nơi chiếc lá là một phần của cách làm bánh.',
  'Vườn Gió Cù Lao lấy khoảng vườn ven sông làm điểm bắt đầu. Khách ở lại có thể chọn buổi phân loại trái, tập ươm cây hoặc đi một vòng có người của vườn dẫn. Vườn ghi rõ phần thực hành tùy mùa. Hai khu nghỉ và thực hành có chức năng riêng.',
  'Xưởng Sợi Mộc đón nhóm bên khung dệt mẫu. Hộ kể cách chuẩn bị sợi, cho khách sờ vật liệu và thực hành một đoạn ngắn dưới hướng dẫn. Tấm lót và bao bình chỉ là mẫu giới thiệu. Bối cảnh tham khảo là nghề dệt chiếu của người Khmer ở Cà Hom.',
  'Sân Lúa Bếp Ấm bố trí phòng ở Nhà hiên lúa và dành Sân bếp đồng cho cơm, thực hành với lá và một buổi đạp xe trong sân. Hộ phù hợp với nhóm muốn ghép nhiều hoạt động trong một chuyến. Mỗi địa điểm có lịch và số khách riêng để hộ chuẩn bị vừa đủ.',
  'Hiên Muối Gió tập trung vào lưu trú và các buổi quan sát trên bờ. Khách có thể dùng bữa tại điểm khi thực đơn đã được xác nhận. Sân thứ hai trưng bày vật dụng để kể chuyện vùng ven biển Ba Động. Lịch phòng có thể tạm đóng để hộ bảo trì.',
  'Bếp Giồng Đất là một gian bếp nhóm nhỏ với bữa trưa, món nhẹ và menu bánh theo suất. Ngoài bàn ăn có góc xem mẫu họa tiết giấy và vật dụng bếp. Nội dung về vùng Ao Bà Om được ghi thành bài riêng để khách tìm hiểu trước khi tới một địa điểm văn hóa thật.',
  'Nhà Hai Bến tổ chức hai nhịp trong ngày. Khách nhận phòng ở Nhà nghỉ bến nhỏ. Buổi xem cây và ghi chép ngoài trời diễn ra ở sân thứ hai. Hoạt động gợi từ mô hình làm vườn ở Cồn Ông. Hộ báo trước nhóm cần chuẩn bị gì cho từng chặng.',
  'Gian Trà Cây Bàng dành cho nhóm muốn dành thời gian đọc và trò chuyện. Một ấm trà, vài món nhẹ và tài liệu ngắn về vùng chợ tạo thành một buổi có nhịp chậm. Hồ sơ này dùng để minh họa trường hợp hợp tác gần tới kỳ gia hạn.',
  'Vườn Lá Soi từng tổ chức buổi quan sát và ép lá trên giấy làm kỷ niệm. Khách tìm hiểu cách phân loại lá từ mẫu có sẵn tại bàn. Hồ sơ này minh họa kỳ hợp tác đã kết thúc và các lượt phục vụ trước đó.',
  'Hộ Tập Sự Lá Sáng đề xuất một bàn quan sát lá dành cho người mới và nhóm nhỏ. Hồ sơ mới đang chờ xét duyệt. Gian đón khách mới là đề xuất cần được xem xét trước khi hộ có thể tiến tới bước hợp tác và mở lịch.',
  'Bếp Sân Đón chuẩn bị hai góc cho khách thử bánh, uống trà và xem dụng cụ gói. Hồ sơ mẫu đã được duyệt. Hộ đang chuẩn bị phương thức phục vụ và chưa nhận đặt chỗ.',
];
const placeDetails = [
  'Mái hiên trước là nơi nhóm ngồi nhận phòng, gửi đồ và nghe giờ trả phòng.',
  'Sân có bàn dài dành cho bữa sáng và hoạt động nhẹ với rau. Nhóm nghỉ tại phòng xem giờ hẹn riêng của sân.',
  'Khu gói bánh có bàn chuẩn bị và bàn dùng bữa riêng trong kịch bản. Nhóm báo trước số người phụ trách gói.',
  'Không gian nghỉ có chỗ để đồ sau khi nhận phòng. Nhóm tập trung ở hiên trước khi sang vườn.',
  'Góc cây sát bờ được bố trí lối quan sát và bàn phân loại mẫu. Hộ hẹn trước điểm tập trung của buổi.',
  'Gian thực hành có bàn trưng vật liệu và khung dệt mẫu. Hộ phát dụng cụ theo nhóm.',
  'Điểm nhận phòng nhìn ra khoảng sân trước. Nhóm đến muộn báo hộ để thống nhất giờ nhận.',
  'Sân dùng cho bữa ăn, các buổi thực hành và bố trí xe trong một số khung. Mỗi hoạt động có khu tập trung riêng.',
  'Hiên nghỉ dành cho khách lưu trú và chờ nhận phòng. Hộ công bố lịch bảo trì theo phòng.',
  'Sân có bàn xem vật dụng và chỗ ngồi để nghe kể chuyện vùng ven biển trong buổi mô phỏng.',
  'Bếp bố trí một bàn phục vụ và một góc đọc mẫu giấy. Khách xem menu trước khi chốt số suất.',
  'Nhà nghỉ là điểm nhận phòng và gửi hành lý của chuyến hai điểm. Các buổi quan sát cây có lịch ở sân khác.',
  'Sân vườn tập trung các buổi ghi chép, gọi tên cây và xem vật dụng nông nghiệp trong mô phỏng.',
  'Một gian có bàn trà và kệ đọc. Hộ sắp xếp giờ để một nhóm dùng bàn và trao đổi thoải mái.',
  'Sân từng dùng để phân loại lá và ép mẫu. Nội dung được giữ cho kịch bản đọc lại đợt phục vụ.',
  'Bàn quan sát lá là phần địa điểm mới đề xuất trong hồ sơ. Khu đón còn chờ xét duyệt.',
  'Gian tập hợp lá, lạt và các dụng cụ mẫu để chuẩn bị cho buổi làm bánh.',
  'Sân phía trước có bàn ngồi chờ và vị trí thử trà. Lịch mở bán chưa được kích hoạt.',
];
const productDetails = [
  'Bánh giòn làm từ mẫu bột gạo và mè. Dùng để giới thiệu món ăn nhẹ đơn giản có thể bẻ nhỏ để chia.',
  'Mẫu thức uống từ lá vườn phơi khô. Hộ sẽ cho biết loại lá và cách pha khi khách hỏi.',
  'Mẫu bánh nếp gói bằng lá và buộc lạt, cắt khoanh khi dùng. Câu chuyện tham khảo cách gói bánh ở Trà Cuôn.',
  'Đậu phộng rang với lá chanh, giới thiệu mùi lá và độ giòn của hạt. Có thành phần đậu phộng.',
  'Mẫu bánh hấp có vỏ nếp và nhân đậu. Có thể xem mặt cắt để nhận biết giữa vỏ và nhân.',
  'Mẫu mứt làm từ vỏ trái được cắt sợi. Hộ trao đổi trước loại trái và mức ngọt của từng mẻ.',
  'Túi hạt có nhãn loại cây, phục vụ phần giới thiệu cách ươm. Hỏi hộ trước khi dùng để gieo.',
  'Tấm lót nhỏ đan bằng sợi thực vật, giới thiệu cách xếp sợi. Có thể dùng lót ly khô.',
  'Bao đan dùng minh họa cách tạo thân tròn và hoàn thiện miệng bao. Hỏi kích thước trước khi dùng.',
  'Dây buộc mẫu se từ sợi thực vật, dành cho gói đồ nhẹ hoặc bài thực hành ở xưởng.',
  'Gạo rang được pha với nước nóng để ngửi mùi hạt. Hộ trao đổi tỷ lệ pha và quy cách mẫu khi khách hỏi.',
  'Mẫu bánh giòn có tôm, dùng minh họa nguyên liệu vùng sông nước. Hỏi thành phần trước khi dùng.',
  'Muối và sả rang là mẫu gia vị rắc. Dùng một ít để nhận biết mùi sả, hỏi hộ về thành phần đi kèm.',
  'Bánh mẫu tạo mùi bằng gừng. Bài giới thiệu nhấn vào cách nạo, trộn và tạo hình nhỏ.',
  'Mẫu mứt có hương lá dứa. Có thể tìm hiểu loại nền mứt và cách lá được dùng tạo mùi.',
  'Túi vải nhỏ để đựng giấy ghi chép trong buổi quan sát cây. Hộ giới thiệu đường may và cách giữ túi khô.',
  'Miếng khoai giòn dùng để xem hình dạng lát và độ dày. Hỏi hộ về loại khoai và cách chế biến mẫu.',
  'Thức uống minh họa từ hạt bắp rang. Có thể ngửi mẫu hạt trước khi pha để phân biệt với trà lá.',
  'Sổ tay làm mẫu có một trang dán lá ép cạnh ô ghi ngày. Giữ khô và tránh cọ mạnh vào mặt lá.',
  'Mẫu bánh bọc lá của hộ đang chuẩn bị mở bán. Hộ thử cách gấp mép lá và giới thiệu nguyên liệu theo mẫu.',
];
const ingredients = {
  'Canh rau mùa': 'rau theo mùa và nước dùng',
  'Bánh lá dùng thử': 'bột gạo hoặc nếp hấp trong lá',
  'Rau luộc và đậu': 'rau luộc và phần đậu ăn kèm',
  'Khoai hấp': 'khoai cắt miếng, hấp mềm',
  'Gỏi rau mô phỏng': 'rau trộn, gia vị chua ngọt',
  'Nước lá vườn': 'nước hãm từ lá dùng trong mẫu',
  'Món kho theo ngày': 'đạm hoặc rau củ và nước kho theo ngày',
  'Canh củ thanh': 'củ cắt miếng nấu trong nước dùng',
  'Cháo rau củ': 'gạo, rau củ cắt nhỏ và nước dùng',
  'Bánh gạo nướng': 'bột gạo tạo miếng, nướng giòn',
  'Bánh ướt rau vườn': 'bánh từ bột gạo, ăn cùng rau',
  'Cá kho phần nhỏ': 'cá, nước kho và gia vị',
  'Trà thảo mộc': 'nước hãm các loại lá dùng trong mẫu',
  'Bánh nếp cuốn': 'bột nếp và phần nhân theo ngày',
  'Cá hấp cuốn rau': 'cá hấp và rau dùng để cuốn',
};
export const editorial = [
  ['CHIM', 'Cồn Chim nằm trên sông Cổ Chiên. Câu chuyện du lịch ở đây gắn với nếp trồng lúa, nuôi tôm và cách người dân dùng chính sinh kế của mình để đón khách. Khi đi chậm, một khoảng ruộng hoặc một dải bờ có thể mở đầu cho câu hỏi về mùa nước và mùa làm việc.\n\nTrong bộ Nếp., Nhà Bờ Rạch là ví dụ hư cấu về cách ghép một đêm nghỉ với một buổi đi bộ cùng hộ. Đọc giờ hẹn của buổi và hỏi hộ trước khi dành thời gian cho một chặng khác.'],
  ['CHIM', 'Cù lao giữa sông có nhịp đi lại khác với khu phố. Với chuyến thăm Cồn Chim, hãy xác nhận điểm tập trung và thông tin qua sông trước ngày đi. Mang nước, mũ và đồ vừa đủ để có thể đi lại thuận tiện.\n\nỞ khu vực đang sản xuất, đi cùng người phụ trách và hỏi trước khi bước vào vườn hoặc chụp người làm việc. Khi đặt trên bộ demo, ghi trước nhu cầu di chuyển hoặc nghỉ giữa chặng để hộ kiểm tra khả năng phục vụ.'],
  ['CUON', 'Bánh tét Trà Cuôn được giới thiệu với lớp nếp bao quanh nhân, bên ngoài là lá chuối được gói thành đòn. Lớp lá giúp giữ hình khi buộc và nấu. Một khoanh bánh cho thấy rõ cách phần nếp và phần nhân được xếp.\n\nNếu được xem làm bánh, thử chú ý cách người gói xoay lá và đặt lạt. Mẫu của Bếp Lá Non chỉ dùng để kể chuyện về thao tác, nguyên liệu từng mẻ được trao đổi riêng.'],
  ['CUON', 'Buổi thử gói bánh có thể chia thành hai phần. Trước hết, xem người làm đặt lá, trải nếp và giữ mép lá khi cuộn. Sau đó mỗi người thực hành buộc phần mẫu trên bàn đã chuẩn bị.\n\nNghề làm bánh tét Trà Cuôn là bối cảnh của buổi. Hoạt động mô phỏng chỉ tập một đoạn thao tác. Nếu muốn dùng bánh, hỏi thành phần, phần nhân và thời lượng chờ trước khi chọn suất.'],
  ['HO', 'Cồn Hô thuộc khu vực xã Nhị Long và là một chủ đề du lịch cộng đồng ven sông Cổ Chiên. Mô hình gắn với miệt vườn giúp người ghé có thể hỏi về cây trồng và việc chăm vườn trong ngày.\n\nỞ Vườn Gió Cù Lao mô phỏng, nhóm tập trung tại bàn mẫu rồi mới đi một vòng quan sát. Nên hỏi cây nào đang có trái. Thông tin một buổi có thể thay đổi theo mùa và lịch của người chăm vườn.'],
  ['HO', 'Bắt đầu bằng một bảng tên cây và ba cột ghi chép: dáng thân, hình lá và khoảng bóng mát. Quan sát một cây từ chỗ đứng được hướng dẫn, rồi đối chiếu tên gọi mà người chăm vườn sử dụng. Có thể phác hình thay vì hái lá.\n\nCồn Hô là bối cảnh miệt vườn của đề cương. Bài thực hành này thuộc kịch bản mô phỏng và có thể dùng lá đã rụng hoặc mẫu được hộ chuẩn bị.'],
  ['CHIEU', 'Nghề làm chiếu Cà Hom của người Khmer ở Trà Vinh được đưa vào Danh mục di sản văn hóa phi vật thể quốc gia. Chiếu lác cho người xem thấy vật liệu và cách tổ chức các sợi trên một mặt dệt.\n\nKhi nhìn tấm chiếu, thử lần theo một sợi từ mép vào giữa và chú ý chỗ đổi màu. Tại xưởng mô phỏng, khách thực hành trên khung nhỏ sau khi xem người hướng dẫn chuẩn bị sợi.'],
  ['CHIEU', 'Chiếc tấm lót mô phỏng dùng sợi thực vật đan thành một mặt nhỏ. Nhìn kỹ phần mép để thấy cách giữ cho các đầu sợi gọn. Tấm lót dành để minh họa thao tác trong xưởng và có thể dùng lót một chiếc ly khô.\n\nBài viết lấy cảm hứng từ nghề chiếu lác Cà Hom. Nếu tìm hiểu một sản phẩm nghề thật, hãy hỏi vật liệu, nơi làm và người thực hiện trước khi ghi thông tin nguồn gốc.'],
  ['CHIM', 'Một chuyến có nhiều hoạt động có thể gặp hộ ở hai nơi khác nhau. Trong ví dụ Sân Lúa Bếp Ấm, Nhà hiên lúa dành cho nhận phòng, còn bữa ăn và buổi quan sát diễn ra tại Sân bếp đồng. Xem từng hạng mục để ghi riêng giờ và điểm hẹn.\n\nCồn Chim là bối cảnh cộng đồng tham khảo. Hai địa điểm trong ví dụ là mô phỏng. Sắp thời gian chuyển điểm sau khi hộ xác nhận thay vì dựa vào địa chỉ hồ sơ.'],
  ['BIEN', 'Ba Động là vùng biển ở khu vực ven bờ Trường Long Hòa, vùng Trà Vinh cũ. Đọc thêm phần giới thiệu của tỉnh giúp nhận ra mối liên hệ của bãi biển với vùng Duyên Hải. Tên cũ vẫn có thể xuất hiện trên tài liệu và biển chỉ dẫn.\n\nỞ Nếp., Hiên Muối Gió chỉ mượn bối cảnh để kể chuyện về gió và đồ dùng ven biển. Hỏi thông tin lối vào và thời tiết từ điểm tham quan thật nếu chuẩn bị đi thực địa.'],
  ['BIEN', 'Một buổi ghi chép trên bờ có thể bắt đầu từ chỗ quan sát được phép tiếp cận. Ghi lại hướng gió, mặt cát và một vật dụng mà người hướng dẫn giới thiệu. Thử mô tả sự khác biệt khi nhìn dọc bờ và khi nhìn ra biển.\n\nBài tập lấy Ba Động làm bối cảnh. Hoạt động mô phỏng dừng ở phần quan sát trên bờ. Với chuyến đi thật, theo quy định tại điểm và hỏi trước nếu cần đổi giờ vì thời tiết.'],
  ['KHMER', 'Ao Bà Om, chùa Âng và Bảo tàng Văn hóa dân tộc Khmer nằm trong cùng một quần thể. Có thể dành một khoảng thời gian riêng để quan sát cảnh quan ao và một khoảng khác để đọc phần giới thiệu tại bảo tàng.\n\nKhi ghé không gian thờ tự, hỏi những nơi khách được vào, theo hướng dẫn tại chỗ và xin phép trước khi chụp. Giờ mở cửa và quy định nên kiểm tra trực tiếp trước chuyến đi.'],
  ['KHMER', 'Khi vào bảo tàng, chọn một hiện vật và đọc trọn chú thích trước khi chụp hoặc ghi tên. Ghi riêng vật liệu được nêu, công dụng và điều còn muốn hỏi. Có thể đối chiếu một từ Khmer với cách viết được sử dụng trên nhãn.\n\nBảo tàng văn hóa Khmer nằm trong quần thể Ao Bà Om và chùa Âng. Hãy hỏi người phụ trách về tài liệu được phép sử dụng nếu muốn viết lại câu chuyện sau chuyến thăm.'],
  ['ONG', 'Cồn Ông được giới thiệu là mô hình du lịch nông nghiệp của vùng Dân Thành trước đây, nay thuộc phường Duyên Hải. Các hoạt động được ghi nhận gồm xem cách gieo hạt, trồng rau và tìm hiểu sinh hoạt làm vườn.\n\nTrong chuyến hai điểm mô phỏng của Nhà Hai Bến, nhóm nghỉ ở một nơi và ghi chép ngoài trời ở sân khác. Hỏi hộ về chỗ ngồi, nước uống và loại cây có thể quan sát trước khi chọn giờ.'],
  ['CHO', 'Chợ Lớn Trà Vinh là điểm mua bán ở khu vực trung tâm đô thị Trà Vinh. Có thể quan sát cách các quầy chia theo loại hàng và hỏi thêm tên gọi của một nguyên liệu địa phương. Nhịp mua bán thường khác với nhịp của một buổi kể chuyện có đặt giờ.\n\nGian Trà Cây Bàng là điểm trao đổi mô phỏng. Khách có thể chọn một câu hỏi về nguyên liệu hoặc đồ dùng bán ở chợ để bắt đầu cuộc trò chuyện.'],
  ['CUON', 'Lá chuối, lạt và khối nếp xuất hiện cùng nhau trong phần giới thiệu cách gói bánh tét Trà Cuôn. Lá làm thành lớp bọc và lạt giữ dáng đòn bánh. Khi học, có thể thực hành với vật liệu mẫu trước khi xem phần gói hoàn chỉnh.\n\nBài dành cho góc học của Bếp Sân Đón. Tên hộ và giá đặc sản trên Nếp. phục vụ kịch bản mô phỏng.'],
];

const money = value => new Intl.NumberFormat('vi-VN').format(value) + ' đồng';
const simulation = 'Nội dung mô phỏng Nếp. dùng cho trình diễn.';
export function prepare(tables) {
  const t = structuredClone(tables);
  const places = new Map(t.places.map(row => [row.code, row.payloadDraft.title.replace(' (mô phỏng)', '')]));
  t.households.forEach((row, i) => {
    const p = row.payloadDraft;
    p.body = householdStories[i] + '\n\n' + simulation;
    p.details.introductionSections = [{ heading: 'Hoạt động của hộ', text: row.model }];
  });
  t.places.forEach((row, i) => {
    row.payloadDraft.body = placeDetails[i] + ' ' + simulation;
    row.payloadDraft.details.directions = 'Điểm hẹn thử. Xem tên điểm trên từng hạng mục; chưa có tọa độ thực địa.';
  });
  t.rooms.forEach(row => {
    const p = row.payloadDraft;
    p.body = p.body.replace('MÔ PHỎNG NẾP. Nội dung chỉ dùng để trình diễn.', '')
      + `Giá ${money(p.nightlyPriceVnd)}/đêm. Nhận phòng từ ${p.checkInTime}, trả trước ${p.checkOutTime} giờ Việt Nam. Hỏi hộ trước khi đến ngoài giờ. ${simulation}`;
  });
  t.menu.forEach(row => { row.description = ingredients[row.payloadDraft.name] + '. Hỏi hộ về nguyên liệu thực tế và món kiêng.'; });
  t.offers.forEach(row => {
    const p = row.payloadDraft;
    const dishes = t.menu.filter(item => item.offer === row.code);
    if (dishes.length) {
      p.addons = dishes.map(item => item.payloadDraft);
      p.terms.scopeDescription += '\n\nMón trong mẫu: ' + dishes.map(item =>
        item.payloadDraft.name + ' (' + ingredients[item.payloadDraft.name] + ', ' + money(item.payloadDraft.unitPriceVnd) + '/phần)'
      ).join('; ') + '.';
    }
  });
  t.services.forEach(row => {
    const p = row.payloadDraft;
    const group = t.offers.filter(offer => offer.service === row.code);
    const prices = group.map(offer => {
      const o = offer.payloadDraft;
      const unit = { PER_PERSON: 'người', PER_GROUP: 'nhóm', FIXED_PACKAGE: 'suất' }[o.pricingType];
      return `${o.name}: ${o.mealMode === 'MENU' ? 'giá theo món chọn' : money(o.unitPriceVnd) + '/' + unit} (${o.minParticipants}–${o.maxParticipants} khách)`;
    });
    p.body = `${p.title.replace(' (mô phỏng)', '')} diễn ra tại ${places.get(row.place)} trong khoảng ${p.defaultDurationMinutes} phút. ${group[0].payloadDraft.terms.scopeDescription}\n\n${prices.join('. ')}. ${simulation}`;
  });
  t.products.forEach((row, i) => {
    const p = row.payloadDraft;
    p.body = productDetails[i] + ` Giá minh họa ${money(p.details.referencePriceVnd)}/${p.details.priceUnit}. Liên hệ hộ để hỏi quy cách. ${simulation}`;
  });
  t.articles.forEach((row, i) => {
    [row.editorialSource, row.payloadDraft.body] = editorial[i];
  });
  return t;
}
