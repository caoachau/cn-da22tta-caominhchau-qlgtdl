export function customerHomeOpenApi({jsonResponse, successSchema}) {
  const text = maxLength => ({type: 'string', maxLength});
  const instant = {type: 'string', format: 'date-time', nullable: true};
  const version = {type: 'integer', minimum: 1};
  const id = {type: 'string', pattern: '^[1-9][0-9]{0,19}$'};
  const object = properties => ({type: 'object', properties, required: Object.keys(properties), additionalProperties: false});
  const presentation = {
    title: {...text(100), minLength: 3}, body: text(220),
    imageUrl: {...text(2048), format: 'uri', pattern: '^https://'},
    target: {type: 'string', enum: ['all', 'rooms', 'services', 'meals', 'products', 'households', 'places']},
  };
  const form = {
    ...presentation, order: {type: 'integer', minimum: 0, maximum: 9999},
    active: {type: 'boolean'}, startsAt: instant, endsAt: instant,
  };
  const publicRow = object({id, ...presentation});
  const adminRow = object({id, ...form, version});
  const items = type => ({type: 'array', items: type});
  const integer = {type: 'integer', minimum: 0};
  const op = (operationId, summary, data, options = {}) => ({
    tags: ['Customer experience'], operationId, summary,
    ...(options.public ? {security: []} : {}),
    ...(options.parameters ? {parameters: options.parameters} : {}),
    ...(options.body ? {
      requestBody: {required: true, content: {'application/json': {schema: object(options.body)}}},
    } : {}),
    responses: {
      [options.status ?? 200]: jsonResponse('Thành công', successSchema(data)),
      default: {$ref: '#/components/responses/ApiError'},
    },
  });
  const adminPath = '/api/v1/admin/home-banners';
  return {
    '/api/v1/public/home-banners': {
      get: op('customerHomeBanners', 'Carousel theo thứ tự và thời gian công khai', object({items: items(publicRow)}), {public: true}),
    },
    [adminPath]: {
      get: op('adminHomeBanners', 'Quản lý banner Khám phá', object({items: items(adminRow), total: integer, page: integer, pageSize: integer}), {
        parameters: ['page', 'pageSize'].map(name => ({name, in: 'query', schema: {type: 'integer', minimum: 1}})),
      }),
      post: op('adminCreateHomeBanner', 'Tạo banner', object({banner: adminRow}), {body: form, status: 201}),
    },
    [adminPath+'/{id}']: {
      put: op('adminUpdateHomeBanner', 'Cập nhật banner và lịch công khai', object({banner: adminRow}), {
        body: {...form, expectedVersion: version}, parameters: [{name: 'id', in: 'path', required: true, schema: id}],
      }),
    },
  };
}
