const marks = {
 room:{place:'Nhà vườn ven mương',max:4,hours:'Nhận từ 14:00 · Trả trước 12:00',facts:'Phòng riêng hai giường · Có khăn và nước uống'},
 room2:{place:'Nhà vườn ven mương',max:4,hours:'Nhận từ 14:00 · Trả trước 12:00',facts:'Phòng thứ hai từ kịch bản kiểm thử tương đương, dùng để đo giỏ hỗn hợp'},
 room3:{place:'Nhà nghỉ Ven Gió',max:4,hours:'Nhận từ 14:00 · Trả trước 12:00',facts:'Phòng riêng hai giường · Có khăn và nước uống'},
 food:{place:'Hiên bếp theo mùa',max:8,min:1,duration:90,hours:'Khung ăn mẫu 12:00–13:30',facts:'Hộ lên món cho cả nhóm · Ghi chú món chay và dị ứng'},
 experience:{place:'Hiên bếp theo mùa',cost:120000,max:8,min:1,duration:120,hours:'Khung trải nghiệm mẫu 09:00–11:00',facts:'Dạo vườn và bờ mương · Đi lại đến điểm hẹn tự túc'},
 package:{place:'Hiên bếp theo mùa',max:5,min:2,duration:120,hours:'Khung gói mẫu 15:00–17:00',facts:'Hoạt động cùng hộ, đồ dùng và bữa nhẹ'},
 product:{place:'',facts:'Đặc sản giới thiệu bởi Vườn mát Cồn Chim · Hỏi hộ về tình trạng cung cấp'}
};
for (const item of nep.catalog) Object.assign(item,marks[item.id]||{});
const houses={
 '1':{name:'Vườn mát Cồn Chim',where:'Cồn Chim, Trà Vinh',photo:'eco.jpg',places:[
   {id:'1',name:'Nhà vườn ven mương',kind:'Lưu trú',photo:'woodhouse.jpg'},
   {id:'2',name:'Hiên bếp theo mùa',kind:'Ăn uống và trải nghiệm',photo:'food.jpg'}],ids:['room','room2','food','experience','package','product']},
 '4':{name:'Nhà Ven Gió',where:'Ba Động, Trà Vinh',photo:'valley.jpg',places:[
   {id:'7',name:'Nhà nghỉ Ven Gió',kind:'Lưu trú',photo:'private_room.jpg'},
   {id:'8',name:'Sân đón khách miền biển',kind:'Điểm phục vụ',photo:'valley.jpg'}],ids:['room3']}
};
const recordsV2 = [
 {id:'1',owner:'1',code:'DC-000001',name:'Ở vườn và dạo vùng nước lợ',partner:'Lan (demo)',state:'upcoming',paid:920000,total:920000,date:'2026-12-19',end:'2026-12-20',time:'09:00',people:2,items:['experience','food','room']},
 {id:'2',owner:'1',code:'DC-000002',name:'Gói một buổi',partner:'Khách thử của hộ',state:'host',paid:0,total:480000,date:'2026-12-20',time:'15:00',people:2,items:['package']},
 {id:'7',owner:'4',code:'DC-000007',name:'Chuyến đi Ba Động',partner:'Lan (demo)',state:'advance',paid:0,total:980000,due:294000,date:'2026-12-19',end:'2026-12-20',time:'09:00',people:2,items:['room3']}
];
const findOrder=(id)=>recordsV2.find(order=>order.id===String(id));
const houseOf=(item)=>item?.id==='room3'?'4':'1';
const isoLocal=(date)=>new Date(date+'T12:00:00');
const isoDate=(date)=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const today='2026-12-16';
const formatDay=(v)=>v?isoLocal(v).toLocaleDateString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric'}):'';
const plusDay=(day,n)=>{const d=isoLocal(day);d.setDate(d.getDate()+n);return isoDate(d);};
const selectedOrder=()=>findOrder(s.orderId);
const currentHouse=()=>houses[s.houseId||'1'];
const openSameOrder=(id,role)=>{
 const record=findOrder(id);
 if(!record||(role==='host'&&record.owner!=='1')){openSheet('Không thể mở đơn',note('Đơn không thuộc phạm vi hộ đang xem','Quay về danh sách của hộ.','warn'));return;}
 s.orderId=record.id;
 navigate(role==='host'?'h-order':'c-order');
};
act.customerOrder=(id)=>openSameOrder(id,'customer');
act.houseOrder=(id)=>openSameOrder(id,'host');
const roleHeading = appHeader;
appHeader=(role,isRoot)=>{
 const header=roleHeading(role,isRoot);
 return role==='host'?header.replace(iconButton('Cài đặt hộ','Gear','go','h-settings'),iconButton('Thông báo','Bell','go','h-alerts',2)):header;
};
names['h-alerts']='Thông báo hộ';
names['h-service-list']='Danh sách dịch vụ';
names['h-equipment']='Điểm và đồ dùng';
nep.host.push(['h-alerts','Thông báo hộ'],['h-service-list','Danh sách dịch vụ'],['h-equipment','Điểm và đồ dùng']);
Object.assign(s,{orderId:'1',houseId:'1',placeId:'2',houseFilter:'all',serviceGroup:'Trải nghiệm',serviceStatus:'Tất cả',serviceQuery:'',calendarDate:'2026-12-19'});
