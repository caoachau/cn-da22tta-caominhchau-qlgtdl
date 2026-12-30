export function workspaceOpenApi({reference,jsonResponse,successSchema}) {
  const id=reference('DatabaseId'), date={type:'string',format:'date-time'}, day={type:'string',format:'date'};
  const integer={type:'integer'}, bool={type:'boolean'}, text=(maxLength=4000)=>({type:'string',maxLength});
  const nullable=value=>({...value,nullable:true});
  const obj=(properties,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false});
  const list=items=>obj({items:{type:'array',items},total:integer,page:integer,pageSize:integer});
  const query=(name,schema,required=false)=>({name,in:'query',schema,required});
  const path=name=>({name,in:'path',required:true,schema:id});
  const paging=[query('page',integer),query('pageSize',integer)];
  const ranges=[query('from',date,true),query('to',date,true)];
  const selector={type:'string',enum:['BOOKING','ROOM','SERVICE','HOUSEHOLD','REQUEST']};
  const key={type:'string',pattern:'^[a-f0-9]{32}$'};
  const token={type:'string',pattern:'^[a-f0-9]{64}$'};
  const badges=obj({chatBadge:bool,notificationBadge:bool});
  const message=obj({id,senderId:id,text:nullable(text()),hasImage:bool,createdAt:date});
  const thread=obj({id,householdId:id,perspective:{type:'string',enum:['HOUSEHOLD','CUSTOMER']},counterpart:text(200),
    context:obj({kind:selector,id,title:text(200)}),unreadCount:integer,
    lastMessage:nullable(obj({text:nullable(text()),hasImage:bool,createdAt:date}))});
  const moneyStats=obj(Object.fromEntries([
    'bookingCount','bookingValueVnd','completedCount','completedValueVnd','receivedVnd','refundedVnd','cashReceivedVnd','transferReceivedVnd','depositsVnd','refundDueVnd','expensesVnd','netCashVnd',
  ].map(name=>[name,integer])));
  const reportPeriod={from:date,to:date,asOf:date,ordersBySource:obj({online:integer,offline:integer})};
  const platformStats=obj({source:nullable({type:'string',enum:['DEMO','PLATFORM_VERIFIED','SEPAY_SANDBOX',null]}),...Object.fromEntries([
    'serviceRevenueVnd','feeVnd','compensationVnd','periodicExpenseVnd','periodicPaidVnd','payoutReceivedVnd',
    'payoutDueVnd','debtVnd','offsetVnd','debtPaidVnd','netCashVnd','customerPaidVnd','customerRefundedVnd',
  ].map(name=>[name,integer]))});
  const reportMode={type:'string',enum:['DIRECT','PLATFORM','COMBINED']};
  const reportSchema={oneOf:[moneyStats,obj({...moneyStats.properties,...reportPeriod,mode:{enum:['DIRECT'],type:'string'}}),
    obj({...reportPeriod,mode:{enum:['PLATFORM'],type:'string'},platform:platformStats}),
    obj({...reportPeriod,mode:{enum:['COMBINED'],type:'string'},platform:platformStats,direct:moneyStats,netCashVnd:integer,bookingValueVnd:integer,completedValueVnd:integer})]};
  const agenda=obj({
    events:{type:'array',items:{type:'object',required:['kind','id','startsAt'],properties:{
      kind:{type:'string',enum:['CHECK_IN','CHECK_OUT','STAY','ACTIVITY','SLOT','BLOCK']},
      id,startsAt:date,endsAt:nullable(date),title:nullable(text(200)),bookingId:id,status:text(32),
      visibility:{type:'string',enum:['PUBLIC','PRIVATE']},source:text(32),offlineChannel:text(32),viaZalo:bool,remaining:integer,capacity:integer,roomId:nullable(id),resourceId:nullable(id),
      serviceId:id,bookability:{type:'string',enum:['AVAILABLE','UNLISTED','RENTAL_UNAVAILABLE','EQUIPMENT_UNAVAILABLE','FULL']},
    },additionalProperties:true}},
    proposalHolds:{type:'array',items:obj({id,title:nullable(text(200)),startsAt:date,endsAt:date,expiresAt:date})},
    resourceUsage:{type:'array',items:obj({id,name:text(150),used:integer,total:integer})},
    warnings:{type:'array',items:obj({id,kind:text(16),title:nullable(text(200)),message:text(200)})},
    truncated:bool,
  });
  const expenseFields={description:text(200),amountVnd:{...integer,minimum:1,maximum:999999999999999},occurredOn:day};
  const expense=obj({id,...expenseFields,voidedAt:nullable(date)});
  const articleFields={kind:{type:'string',enum:['CULTURE','PLACE_STORY','PRODUCT_ORIGIN','EXPERIENCE_GUIDE']},title:text(200),body:text(20000)};
  const article=obj({id,...articleFields,status:text(32),visibility:{type:'string',enum:['VISIBLE','HIDDEN']},revisionId:id,version:integer,reviewNote:nullable(text(2000)),
    submittedAt:nullable(date),publishedRevisionId:nullable(id),archivedAt:nullable(date),token});
  const publicArticle=obj({id,...articleFields,householdId:id,householdTitle:text(200),publishedAt:date});
  const success=(schema,description='Success')=>jsonResponse(description,successSchema(schema));
  const responseError={$ref:'#/components/responses/ApiError'};
  const op=(operationId,summary,schema,{params=[],body,status=200,anonymous=false,requestMime='application/json',binary=false}={})=>({
    operationId,summary,tags:['Không gian hộ dân'],
    security:anonymous?[]:[{BearerAuth:[]}],parameters:params,
    ...(body?{requestBody:{required:true,content:{[requestMime]:{schema:body}}}}:{}),
    responses:{[status]:binary?{description:'Ảnh WebP riêng tư',content:{'image/webp':{schema:{type:'string',format:'binary'}}}}:success(schema),
      default:responseError},
  });
  const root='/api/v1/households/me/workspace', chat='/api/v1/chat', threadPath=chat+'/threads/{threadId}';
  const articles='/api/v1/households/me/articles', articlePath=articles+'/{articleId}';
  const params=[path('threadId')], articleParams=[path('articleId')];
  const sent=obj({message,replayed:bool});
  const shown=obj({article});
  return {
    paths:{
      [chat+'/unread-count']:{get:op('chatUnreadCount','Số tin nhắn chưa đọc của người tham gia',obj({unreadCount:integer}))},
      [chat+'/threads']:{
        get:op('chatThreads','Tìm cuộc trò chuyện đã có tin nhắn',list(thread),{params:[...paging,query('q',text(100)),query('unreadOnly',{type:'string',enum:['true','false']})]}),
        post:op('openChatThread','Mở hội thoại theo đối tượng thuộc quyền truy cập',obj({thread}),{body:obj({kind:selector,id})}),
      },
      [threadPath]:{get:op('readChatThread','Xem hội thoại, 30 tin mỗi lần',obj({thread,messages:{type:'array',items:message},hasOlder:bool}),{params:[...params,query('before',id)]})},
      [threadPath+'/read']:{post:op('markChatRead','Đánh dấu đã đọc đến tin được chỉ định',obj({read:bool}),{params,body:obj({through:id})})},
      [threadPath+'/messages']:{post:op('sendChatText','Gửi tin nhắn văn bản có khóa chống lặp',sent,{params,body:obj({key,text:text()}),status:201})},
      [threadPath+'/images']:{post:op('sendChatPhoto','Gửi ảnh JPEG, PNG hoặc WebP tối đa 8 MB',sent,{params:[...params,query('key',key,true)],body:{type:'string',format:'binary'},requestMime:'application/octet-stream',status:201})},
      [threadPath+'/images/{messageId}']:{get:op('readChatPhoto','Tải ảnh bằng xác thực người tham gia',null,{params:[...params,path('messageId')],binary:true})},
      [root+'/agenda']:{get:op('hostAgenda','Lịch phòng, dịch vụ, tài nguyên và lịch chặn',agenda,{params:[...ranges,...['roomId','serviceId','resourceId'].map(name=>query(name,id)),query('includeBookability',{type:'string',enum:['true','false']})]})},
      [root+'/report']:{get:op('hostBusinessReport','Báo cáo trực tiếp, qua Nếp hoặc hai nguồn trong kỳ',reportSchema,{params:[...ranges,query('mode',reportMode)]})},
      [root+'/receivables']:{get:op('hostReceivables','Khách chưa trả đủ',obj({
        ...list(obj({bookingId:id,bookingCode:text(40),customerName:text(150),phone:text(32),title:nullable(text(200)),
          status:{type:'string',enum:['CONFIRMED','COMPLETED']},startsAt:date,balanceDueVnd:integer,canChat:bool})).properties,balanceDueVnd:integer,
      }),{params:paging})},
      [root+'/expenses']:{
        get:op('hostExpenses','Danh sách khoản chi theo ngày',list(expense),{params:[...paging,query('from',day,true),query('to',day,true)]}),
        post:op('recordHostExpense','Ghi khoản chi có khóa chống lặp',obj({expense}),{body:obj({...expenseFields,key}),status:201}),
      },
      [root+'/expenses/{expenseId}/void']:{post:op('voidHostExpense','Loại khoản ghi sai khỏi báo cáo và giữ lịch sử',obj({expense}),{params:[path('expenseId')]})},
      [root+'/preferences']:{
        get:op('hostBadgePreferences','Tùy chọn hiển thị số chưa đọc',badges),
        put:op('saveHostBadgePreferences','Lưu tùy chọn hiển thị số chưa đọc',badges,{body:badges}),
      },
      '/api/v1/auth/me/password':{post:op('changeHostPassword','Đổi mật khẩu hộ dân và thu hồi các phiên đăng nhập khác',obj({changed:bool}),{body:obj({currentPassword:text(128),newPassword:{...text(128),minLength:15}})})},
      [articles]:{
        get:op('hostArticles','Danh sách bài viết của chính hộ',list(article),{params:paging}),
        post:op('createHostArticle','Soạn bài viết địa phương',shown,{body:obj(articleFields),status:201}),
      },
      [articlePath]:{
        get:op('hostArticle','Xem phiên bản bài viết mới nhất',shown,{params:articleParams}),
        patch:op('editHostArticle','Chỉnh nháp hoặc tạo phiên bản mới',shown,{params:articleParams,body:obj({...articleFields,expectedToken:token})}),
      },
      [articlePath+'/submit']:{post:op('submitHostArticle','Hộ đã duyệt tự công khai bài viết',shown,{params:articleParams,body:obj({expectedToken:token})})},
      [articlePath+'/visibility']:{patch:op('setHostArticleVisibility','Hộ quản lý hiển thị bài viết theo quyền kiểm soát của Admin',shown,{params:articleParams,body:obj({expectedToken:token,visibility:{type:'string',enum:['VISIBLE','HIDDEN']}})})},
      '/api/v1/admin/article-submissions':{get:op('pendingHostArticles','Quản trị xem bài viết chờ duyệt',list(article),{params:paging})},
      '/api/v1/admin/article-submissions/{revisionId}/review':{post:op('reviewHostArticle','Quản trị duyệt hoặc yêu cầu chỉnh phiên bản bài viết',shown,{
        params:[path('revisionId')],body:obj({decision:{type:'string',enum:['APPROVED','REJECTED']},note:text(2000)},['decision']),
      })},
      '/api/v1/public/households/{householdId}/articles':{get:op('publishedHostArticles','Bài viết đã duyệt của hộ đang công khai',list(publicArticle),{
        params:[path('householdId'),...paging],anonymous:true,
      })},
      '/api/v1/public/articles':{get:op('publicArticles','Tìm bài viết địa phương đã công khai',list(publicArticle),{
        params:[...paging,{name:'q',in:'query',schema:text(100)}],anonymous:true,
      })},
      '/api/v1/public/articles/{articleId}':{get:op('publicArticle','Đọc bài viết địa phương',obj({article:publicArticle}),{
        params:articleParams,anonymous:true,
      })},
    },
    schemas:{},
  };
}
