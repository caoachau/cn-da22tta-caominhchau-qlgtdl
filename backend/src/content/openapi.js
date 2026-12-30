import { productUnits } from './product-inventory.js';
export function contentOpenApi({ reference, jsonResponse, successSchema }) {
  const object = properties => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
  const text = maxLength => ({type:'string',maxLength});
  const token = { type: 'string', pattern: '^[a-f0-9]{64}$' };
  const version = { type: 'integer', minimum: 1, maximum: 4294967295 };
  const ref = { revisionId: reference('DatabaseId'), version };
  const imageRef = { ...ref, expectedToken: token };
  const image = object({ id: reference('DatabaseId'), url: { type: 'string', pattern: '^/media/[a-f0-9-]{36}\\.webp$' },
    mimeType: { type: 'string', enum: ['image/webp'] }, sizeBytes: { type: 'integer', minimum: 1 },
    sortOrder: { type: 'integer', minimum: 0, maximum: 11 }, isCover: { type: 'boolean' }, caption: { type: 'string', nullable: true, maxLength: 500 } });
  const images = { type: 'array', maxItems: 12, items: image };
  const avatar = {...image,properties:{...image.properties,sortOrder:{type:'integer',enum:[12]},isCover:{type:'boolean',enum:[false]}}};
  const photos = properties => ({...object({...properties,avatar}),required:Object.keys(properties)});
  const parameter = name => ({ name, in: 'path', required: true, schema: reference('DatabaseId') });
  const operation = (operationId, summary, response, parameters = [], body, publicRoute = false) => ({
    operationId, summary, tags: ['Content management'], security: publicRoute ? [] : [{ BearerAuth: [] }], parameters,
    ...(body ? { requestBody: { required: true, content: { 'application/json': { schema: reference(body) } } } } : {}),
    responses: { 200: jsonResponse('Success; Cache-Control: no-store', reference(response)), default: { $ref: '#/components/responses/ApiError' } },
  });
  const paths = {};
  for (const [kind, base, idName] of [
    ['households', '/api/v1/households/me', null],
    ['places', '/api/v1/households/me/places/{placeId}', 'placeId'],
    ['rooms', '/api/v1/households/me/rooms/{roomId}', 'roomId'],
    ['services', '/api/v1/households/me/services/{serviceId}', 'serviceId'],
    ['products', '/api/v1/households/me/products/{resourceId}', 'resourceId'],
  ]) {
    const params = idName ? [parameter(idName)] : [];
    paths[base] = { delete: operation(`archive-${kind}`, 'Xóa mềm và lưu trữ; giữ lịch sử, ảnh và cam kết đã có', 'ContentArchiveResponse', params, 'ContentArchiveRequest') };
    if (idName) {
      paths[`${base}/booking-commitments`] = { get: operation(`booking-commitments-${kind}`, 'Xem các đơn còn cam kết của nội dung thuộc hộ', 'ContentCommitmentsResponse', params) };
      paths[`${base}/discard`] = { post: operation(`discard-${kind}`, 'Xóa bản nháp chưa từng gửi duyệt và chưa có liên kết', 'ContentDiscardResponse', params, 'ContentArchiveRequest') };
    }
    paths[`${base}/restore`] = { post: operation(`restore-${kind}`, 'Khôi phục hồ sơ đã lưu trữ', 'ContentArchiveResponse', params, 'ContentArchiveRequest') };
    const upload = operation(`upload-image-${kind}`, 'Tải một ảnh JPEG/PNG/WebP (tối đa 8 MiB, 25 MP) vào bản nháp', 'ContentImagesResponse', [
      ...params, ...Object.entries(imageRef).map(([name, schema]) => ({ name, in: 'query', required: true, schema })),
    ]);
    upload.requestBody = { required: true, content: Object.fromEntries(['application/octet-stream', 'image/jpeg', 'image/png', 'image/webp']
      .map(mime => [mime, { schema: { type: 'string', format: 'binary' } }])) };
    upload.responses[201] = upload.responses[200]; delete upload.responses[200];
    paths[`${base}/images`] = {
      get: operation(`list-images-${kind}`, 'Ảnh của phiên bản hiện tại hoặc lịch sử thuộc chính hộ', 'ContentImagesResponse',
        [...params, { name: 'revisionId', in: 'query', schema: reference('DatabaseId') }]), post: upload,
    };
    const batch = operation(`batch-images-${kind}`, 'Tải cả lô ảnh theo các độ dài đã khai báo. Có thể chọn ảnh bìa và ảnh đại diện của hộ.', 'ContentImagesResponse', [
      ...params, ...Object.entries(imageRef).map(([name, schema]) => ({name,in:'query',required:true,schema})),
      {name:'sizes',in:'query',required:true,schema:{type:'string'},description:'Độ dài của từng tệp phân tách bằng dấu phẩy. Tối đa 8 MiB mỗi tệp và 24 MiB cả lô.'},
      {name:'cover',in:'query',schema:{type:'integer',minimum:1,maximum:12},description:'Vị trí ảnh bìa trong các ảnh thư viện mới, bắt đầu từ 1.'},
      {name:'avatar',in:'query',schema:{type:'string',enum:['true']},description:'Chỉ dùng cho hồ sơ hộ. Tệp đầu tiên là ảnh đại diện.'},
      {name:'batchKey',in:'query',schema:{type:'string',minLength:16,maxLength:100,pattern:'^[A-Za-z0-9_-]+$'}},
    ]);
    batch.requestBody = {required:true,content:{'application/octet-stream':{schema:{type:'string',format:'binary'}}}};
    batch.responses[201] = batch.responses[200]; delete batch.responses[200];
    paths[`${base}/images/batch`] = {post:batch};
    paths[`${base}/images/order`] = { put: operation(`order-images-${kind}`, 'Đổi thứ tự và chọn ảnh bìa bản nháp', 'ContentImagesResponse', params, 'ContentImageOrderRequest') };
    paths[`${base}/images/{imageId}`] = { delete: operation(`remove-image-${kind}`, 'Gỡ ảnh khỏi bản nháp; giữ các phiên bản cũ', 'ContentImagesResponse', [...params, parameter('imageId')], 'ContentImageReference') };
    paths[`/api/v1/public/${kind}/{resourceId}/images`] = { get: operation(`public-images-${kind}`, 'Ảnh trong phiên bản đang công khai và đủ điều kiện', 'PublicContentImagesResponse', [parameter('resourceId')], undefined, true) };
  }
  const products = '/api/v1/households/me/products';
  const product = `${products}/{resourceId}`;
  const submissions = '/api/v1/admin/product-submissions';
  const submission = `${submissions}/{revisionId}`;
  const paging = ['page','pageSize'].map(name => ({name,in:'query',schema:{type:'integer',minimum:1,maximum:name==='page'?100000:100}}));
  const household = {name:'householdId',in:'query',schema:reference('DatabaseId')};
  const moderationKind = {type:'string',enum:['households','places','rooms','services','products','articles']};
  const moderationKindParam = {name:'kind',in:'path',required:true,schema:moderationKind};
  paths['/api/v1/admin/content-moderation/{kind}'] = {get:operation('list-content-moderation','Admin xem và kiểm soát nội dung hộ công khai','ContentModerationListResponse',[moderationKindParam,...paging,household,{name:'q',in:'query',schema:{type:'string',minLength:1,maxLength:100}}])};
  paths['/api/v1/admin/content-moderation/{kind}/{resourceId}'] = {post:operation('moderate-content','Admin tạm ẩn hoặc gỡ hạn chế nội dung','ContentModerationResponse',[moderationKindParam,parameter('resourceId')],'ContentModerationRequest')};
  paths['/api/v1/public/products'] = {get: operation('public-products', 'Sản phẩm đã duyệt và đang cung cấp', 'PublicProductsResponse', [...paging, household, {name:'q',in:'query',schema:text(100)}], undefined, true)};
  paths['/api/v1/public/products/{resourceId}'] = {get: operation('public-product-detail', 'Chi tiết đặc sản công khai', 'PublicProductResponse', [parameter('resourceId')], undefined, true)};
  const createProduct = operation('create-product', 'Tạo bản nháp sản phẩm', 'ProductResponse', [], 'ProductProfileRequest');
  createProduct.responses[201] = createProduct.responses[200]; delete createProduct.responses[200];
  paths[products] = {get: operation('list-products', 'Sản phẩm của hộ', 'ProductListResponse', [...paging,{name:'q',in:'query',schema:{type:'string',maxLength:100}},{name:'state',in:'query',schema:{type:'string',enum:['ACTIVE','PAUSED','REVIEW','ARCHIVED','HIDDEN']}},{name:'categoryId',in:'query',schema:reference('DatabaseId')}]), post:createProduct};
  paths[product].get = operation('get-product', 'Xem sản phẩm của hộ', 'ProductResponse', [parameter('resourceId')]);
  paths[`${product}/profile`] = {put: operation('save-product', 'Lưu phiên bản sản phẩm mới', 'ProductResponse', [parameter('resourceId')], 'ProductSaveRequest')};
  paths[`${product}/revisions`] = {get: operation('product-history', 'Lịch sử phiên bản sản phẩm', 'ProductHistoryResponse', [parameter('resourceId'), ...paging])};
  paths[`${product}/submissions`] = {post: operation('submit-product', 'Hộ đã duyệt tự công khai sản phẩm', 'ProductResponse', [parameter('resourceId')], 'ProductSubmissionRequest')};
  paths[`${product}/inventory`] = {put:operation('product-stock','Cập nhật số lượng vật lý','ProductResponse',[parameter('resourceId')],'ProductStockRequest')};
  paths[`${product}/status`] = {patch: operation('product-status', 'Đổi trạng thái cung cấp hoặc hiển thị', 'ProductResponse', [parameter('resourceId')], 'ProductStatusRequest')};
  paths[submissions] = {get: operation('product-review-list', 'Danh sách phiên bản sản phẩm cần xét duyệt', 'ProductReviewListResponse', [...paging, household, {name:'status',in:'query',schema:{type:'string',enum:['PENDING','APPROVED','REJECTED']}}])};
  paths[submission] = {get: operation('product-review-detail', 'Xem phiên bản sản phẩm đã gửi', 'ProductResponse', [parameter('revisionId')])};
  paths[`${submission}/review`] = {post: operation('review-product', 'Duyệt hoặc yêu cầu điều chỉnh sản phẩm', 'ProductResponse', [parameter('revisionId')], 'ProductReviewRequest')};
  paths['/api/v1/admin/revisions/{revisionId}/images'] = { get: operation('admin-revision-images', 'ADMIN xem ảnh phiên bản đã gửi xét duyệt', 'ContentImagesResponse', [parameter('revisionId')]) };
  paths['/api/v1/media/{key}'] = { get: {
    operationId: 'get-content-image', summary: 'Đọc ảnh công khai; bản nháp yêu cầu Bearer của chủ hộ hoặc ADMIN',
    tags: ['Content management'], security: [{}, { BearerAuth: [] }],
    parameters: [{ name: 'key', in: 'path', required: true, schema: { type: 'string', pattern: '^[a-f0-9-]{36}\\.webp$' } }],
    responses: { 200: { description: 'WebP; private, no-store; nosniff', content: { 'image/webp': { schema: { type: 'string', format: 'binary' } } } }, default: { $ref: '#/components/responses/ApiError' } },
  } };
  const date = {type:'string',format:'date-time',nullable:true};
  const price = {type:'integer',minimum:0,maximum:999999999999999};
  const unit={type:'string',enum:productUnits};
  const quantity={type:'integer',minimum:0,maximum:1_000_000_000_000};
  const inventory={unit,physicalMinor:quantity};
  const pricingMode={type:'string',enum:['FIXED','REFERENCE','CONTACT']};
  const profile = {title:{...text(200),minLength:3},body:{...text(20000),minLength:20},
    details:{type:'object',additionalProperties:false,properties:{categoryId:reference('DatabaseId'),referencePriceVnd:price,priceUnit:text(60),availability:{type:"string",enum:["IN_STOCK","ASK","SEASONAL","OUT_OF_STOCK"]},pickup:text(300),pricingMode,fixedPriceVnd:price,saleUnit:unit,pickupPlaceId:reference('DatabaseId')}}};
  const status = {type:'string',enum:['DRAFT','PENDING','APPROVED','REJECTED']};
  const state = {supplyStatus:{type:'string',enum:['AVAILABLE','COMING_SOON','OUT_OF_SEASON','DISCONTINUED']},visibility:{type:'string',enum:['VISIBLE','HIDDEN']}};
  const root = {id:reference('DatabaseId'),householdId:reference('DatabaseId'),code:text(40),...state,archivedAt:date,publishedRevisionId:{type:'string',nullable:true}};
  const revision = object({...ref,...profile,status,submittedAt:date,reviewedAt:date,createdAt:date,reviewNote:{...text(2000),nullable:true}});
  const productView = object({product:object(root),inventory:{...object({...inventory,heldMinor:quantity,committedMinor:quantity,availableMinor:quantity}),nullable:true},profile:revision,publishedProfile:{...revision,nullable:true}});
  const page = items => successSchema(object({items:{type:'array',items},total:{type:'integer',minimum:0},page:{type:'integer',minimum:1},pageSize:{type:'integer',minimum:1}}));
  const moderation = {kind:moderationKind,id:reference('DatabaseId'),householdId:reference('DatabaseId'),visibility:state.visibility,
    publishedRevisionId:{type:'string',nullable:true},archivedAt:date,hiddenByAdmin:{type:'boolean'},reason:{...text(2000),nullable:true},token};
  const publicProduct = object({...root,pricingMode,fixedPriceVnd:{...price,nullable:true},saleUnit:{...unit,nullable:true,enum:[...unit.enum,null]},availableMinor:quantity,pickupInfo:{type:'object',nullable:true,additionalProperties:true},purchaseState:text(20),availability:{...text(20),nullable:true},categoryName:{...text(150),nullable:true},contactPhone:{...text(32),nullable:true},pickup:{...text(300),nullable:true},title:text(200),body:text(20000),referencePriceVnd:{...price,nullable:true},
    priceUnit:{...text(60),nullable:true},publishedAt:date,householdTitle:text(200),locality:{...text(200),nullable:true}});
  return { paths, schemas: {
    ContentModerationRequest:object({expectedToken:token,hidden:{type:'boolean'},reason:{...text(2000),minLength:1}}),
    ContentModerationListResponse:page({
      ...object({...moderation,revisionId:reference('DatabaseId'),title:text(200),body:text(20000),householdTitle:text(200),profileStatus:status}),
      properties:{...moderation,revisionId:reference('DatabaseId'),title:text(200),body:text(20000),householdTitle:text(200),profileStatus:status,
        sale:{type:'object',additionalProperties:true}},
    }),
    ContentModerationResponse:successSchema(object({content:object(moderation),changed:{type:'boolean'}})),
    ProductStockRequest:object({...inventory,expectedPhysicalMinor:quantity}),
    ProductProfileRequest:{...object({...profile,inventory:{...object(inventory),properties:{...inventory,expectedPhysicalMinor:quantity}}}),required:['title','body']},
    ProductSaveRequest:{...object({...profile,...ref,inventory:{...object(inventory),properties:{...inventory,expectedPhysicalMinor:quantity}}}),required:['title','body','revisionId','version']},
    ProductSubmissionRequest:object(ref),
    ProductStatusRequest:object({...state,expectedState:object(state),reason:text(2000)}),
    ProductReviewRequest:{...object({version,decision:{type:'string',enum:['APPROVED','REJECTED']},reason:text(2000)}),required:['version','decision']},
    ProductResponse:successSchema(productView),
    ProductListResponse:page(object({...productView.properties,coverUrl:{type:'string',nullable:true}})),
    ProductHistoryResponse:page(revision),
    PublicProductsResponse:page(publicProduct),
    PublicProductResponse:successSchema(object({product:publicProduct})),
    ProductReviewListResponse:page(object({revisionId:reference('DatabaseId'),productId:reference('DatabaseId'),householdId:reference('DatabaseId'),version,title:text(200),status,submittedAt:date,reviewedAt:date})),
    ContentImage: image, ContentImageReference: object(imageRef),
    ContentImageOrderRequest: object({ ...imageRef, imageIds: { type: 'array', maxItems: 12, uniqueItems: true, items: reference('DatabaseId') }, coverImageId: { ...reference('DatabaseId'), nullable: true } }),
    ContentArchiveRequest: object({ ...ref, reason: { type: 'string', minLength: 1, maxLength: 2000 } }),
    ContentArchiveResponse: successSchema(object({ id: reference('DatabaseId'), archivedAt: { type: 'string', format: 'date-time', nullable: true }, changed: { type: 'boolean' } })),
    ContentDiscardResponse: successSchema(object({ id: reference('DatabaseId'), deleted: { type: 'boolean', enum: [true] } })),
    ContentCommitmentsResponse: successSchema(object({ items: { type: 'array', maxItems: 20, items: object({
      bookingId: reference('DatabaseId'), guestName: { type: 'string' }, status: { type: 'string' },
      startsAt: { type: 'string', format: 'date-time' }, endsAt: { type: 'string', format: 'date-time' },
    }) } })),
    ContentImagesResponse: successSchema(photos({ ...ref, status: { type: 'string', enum: ['DRAFT', 'PENDING', 'APPROVED', 'REJECTED'] }, images, mediaToken: token })),
    PublicContentImagesResponse: successSchema(photos({ images })),
  } };
}
