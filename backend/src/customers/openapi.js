export function customersOpenApi({ reference, jsonResponse, successSchema }) {
  const id = reference('DatabaseId'), vnd = reference('VndAmount'), token = { type: 'string', pattern: '^[a-f0-9]{64}$' };
  const text = maxLength => ({ type: 'string', maxLength });
  const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', additionalProperties: false, properties, required });
  const nullableText = { type: 'string', nullable: true };
  const date = { type: 'string', format: 'date-time', nullable: true };
  const positive = maximum => ({ type: 'integer', minimum: 1, maximum });
  const arr = items => ({ type: 'array', items });
  const child = (name, root) => ({ $ref: `#/components/schemas/${name}/properties/data${root ? `/properties/${root}` : ''}` });
  const household = obj({ id, code: text(40), title: text(200), body: text(20000), revisionId: id,
    avatarUrl: text(100),
    bookingCount: { type: 'integer', minimum: 1 },
    averageRating: { type: 'number', minimum: 1, maximum: 5 },
    reviewCount: { type: 'integer', minimum: 1 },
    details: obj({ address: nullableText, locality: nullableText, contactPhone: nullableText, zaloContact: nullableText, aliases: arr(text(200)),
      introductionSections: arr(obj({ heading: text(150), text: text(4000) })) }), contentUpdatedAt: date, publishedAt: date, canonicalPath: text(200) },
    ['id','code','title','body','revisionId','details','contentUpdatedAt','publishedAt','canonicalPath']);
  const page = items => obj({ items: arr(items), total: { type: 'integer', minimum: 0 }, page: positive(100000), pageSize: positive(100) });
  const roomLine = obj({ kind: { type: 'string', enum: ['ROOM'] }, id, participants: positive(10000), nights: positive(366) });
  const serviceLine = obj({ kind: { type: 'string', enum: ['SERVICE'] }, id, offerId: id, participants: positive(10000), units: positive(10000), minutes: positive(527040),
    addons: { ...arr(obj({ key: { type: 'string', minLength: 1, maxLength: 64 }, quantity: positive(100000) })), maxItems: 32 } }, ['kind','id','offerId','participants']);
  const estimate = obj({ items: { type: 'array', minItems: 1, maxItems: 20, items: { oneOf: [roomLine, serviceLine] } }, extraCostVnd: vnd, groupSize: positive(10000) }, ['items']);
  const path = (name, schema = id) => ({ name, in: 'path', required: true, schema });
  const infoParams = [path('type', { type: 'string', enum: ['HOUSEHOLD','ROOM','SERVICE'] }), path('id')];
  const operation = (operationId, summary, data, { parameters = [], body, auth = false, description } = {}) => ({
    operationId, summary, ...(description?{description}:{}), tags: ['Customer experience'], security: auth ? [{ BearerAuth: [] }] : [], parameters,
    ...(body ? { requestBody: { required: true, content: { 'application/json': { schema: body } } } } : {}),
    responses: { 200: jsonResponse('Success; Cache-Control: no-store', successSchema(data)), default: { $ref: '#/components/responses/ApiError' } },
  });
  const information = obj({ item: { oneOf: [household, child('PublicRoomResponse','room'), child('PublicServiceResponse','service')] },
    information: obj({ token, confirmedAt: date, previousConfirmationAt: date, source: { type: 'string', enum: ['HOUSEHOLD'] }, checkedAt: date }) });
  return { schemas: { PublicHousehold: household, EstimateRequest: estimate }, paths: {
    '/api/v1/public/households': { get: operation('listPublicHouseholds','Tìm hộ đã công khai theo tên, tên gọi khác hoặc địa phương',page(household), { parameters: [
      { name: 'q', in: 'query', schema: { type: 'string', minLength: 1, maxLength: 100 } },
      { name: 'sort', in: 'query', schema: { type: 'string', enum: ['BOOKED','TOP_RATED'] },
        description: 'BOOKED ranks households by confirmed or completed platform bookings. TOP_RATED ranks households by average approved rating, then by review count. Only scored households are included.' },
      { name: 'page', in: 'query', schema: positive(100000) }, { name: 'pageSize', in: 'query', schema: positive(100) }], description: 'Only approved, visible, unarchived households with active owners. Uses approved profile and accent-insensitive search; no account data or draft.' }) },
    '/api/v1/public/households/{id}': { get: operation('getPublicHousehold','Trang hộ và danh sách dịch vụ/phòng/điểm đã duyệt',obj({ household,
      services: child('PublicServiceListResponse'), rooms: child('PublicRoomListResponse'), places: child('PublicPlaceListResponse') }), { parameters: [path('id')], description: 'Each child list has its own page, total and pageSize. Continue through the corresponding public list filtered by householdId.' }) },
    '/api/v1/public/information/{type}/{id}': { get: operation('getPublicInformation','Đọc bản công khai và lần xác nhận còn khớp nội dung/giá',information,{ parameters: infoParams, description: 'Confirmation is a household attestation, not an independent inspection. A changed public payload invalidates confirmedAt; publishedAt is not a price confirmation date.' }) },
    '/api/v1/households/me/information/{type}/{id}/confirm': { post: operation('confirmPublicInformation','Hộ xác nhận lại thông tin và giá đang công khai',obj({ confirmed: { type: 'boolean' } }),{ parameters: infoParams, auth: true, body: obj({ expectedToken: token }), description: 'Own HOUSEHOLD only; checks live ownership, publication and exact public token under household lock, then records audit. Does not change catalog or booking prices.' }) },
    '/api/v1/public/estimates': { post: operation('estimatePublicSelections','Dự toán nhóm từ giá công khai, không giữ chỗ',obj({ estimate: obj({
      items: arr({ type: 'object', required: ['kind','id','status','totalVnd'], properties: { kind: { type: 'string', enum: ['ROOM','SERVICE'] }, id,
        status: { type: 'string', enum: ['PRICED','UNAVAILABLE','INVALID_SELECTION'] }, totalVnd: { type: 'integer', minimum: 0, nullable: true } }, additionalProperties: true }),
      groups: arr(obj({ householdId: id, subtotalVnd: vnd })), subtotalVnd: vnd, extraCostVnd: vnd, totalKnownVnd: vnd, unpricedCount: { type: 'integer', minimum: 0 },
      groupSize: { ...positive(10000), nullable: true }, calculatedAt: date, reservesCapacity: { type: 'boolean', enum: [false] }, requiresQuote: { type: 'boolean', enum: [true] },
    }) }),{ body: estimate, description: 'At most 20 selections. Server public prices and shared booking pricing rules; explicit participants per item, nights, units, duration and addons. Missing/invalid lines have null total, never zero. No capacity check, reservation, quote token or payment. Slot price overrides require a later dated quote. Bounded per-IP rate limit.' }) },
  } };
}
