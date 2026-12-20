export function authOpenApi({ reference, jsonResponse, successSchema }) {
  const request = (name) => ({ required: true, content: { 'application/json': { schema: reference(name) } } });
  const operation = (operationId, summary, responseName, { body, secured = false, status = 200, errors = [] } = {}) => ({
    operationId, tags: ['Authentication'], summary,
    security: secured ? [{ BearerAuth: [] }] : [],
    ...(body ? { requestBody: request(body) } : {}),
    responses: {
      [status]: jsonResponse('Success; Cache-Control: no-store', reference(responseName)),
      ...Object.fromEntries(errors.map((code) => [code, { $ref: '#/components/responses/ApiError' }])),
      default: { $ref: '#/components/responses/ApiError' },
    },
  });
  const email = { type: 'string', format: 'email', maxLength: 254, description: 'Trimmed and lowercased before lookup/storage.' };
  const phone = { type: 'string', minLength: 8, maxLength: 32, pattern: '^\\+?[0-9 ()-]+$' };
  const role = {type:'string',enum:['CUSTOMER','HOUSEHOLD','ADMIN']};
  const status = {type:'string',enum:['ACTIVE','BLOCKED','DELETED']};
  const reason = {type:'string',minLength:1,maxLength:2000};
  const object = properties => ({type:'object',additionalProperties:false,required:Object.keys(properties),properties});
  const userId = {name:'userId',in:'path',required:true,schema:reference('DatabaseId')};
  return {
    paths: {
      '/api/v1/auth/register': { post: operation('registerCustomer', 'Create a CUSTOMER account and session', 'AuthResponse', {
        body: 'RegisterRequest', status: 201, errors: [409, 415, 422, 429],
      }) },
      '/api/v1/auth/login': { post: operation('login', 'Sign in as CUSTOMER, HOUSEHOLD or ADMIN', 'AuthResponse', {
        body: 'LoginRequest', errors: [401, 415, 422, 429],
      }) },
      '/api/v1/auth/refresh': { post: {
        ...operation('refreshSession', 'Rotate an opaque refresh token and issue a new access JWT', 'AuthResponse', {
          body: 'RefreshRequest', errors: [401, 415, 422, 429],
        }),
        description: 'Single-use refresh token. Atomic rotation preserves the original seven-day session expiry. '
          + 'Clients must serialize refresh calls and replace both tokens after success.',
      } },
      '/api/v1/auth/me': {
        get: operation('getCurrentUser', 'Read the current active account and live role', 'CurrentUserResponse', { secured: true, errors: [401, 403] }),
        patch: operation('updateOwnProfile', 'Update the current customer or household contact information', 'CurrentUserResponse', { body: 'UpdateOwnProfile', secured: true, errors: [401, 403, 422] }),
      },
      '/api/v1/auth/logout': { post: {
        ...operation('logout', 'Revoke the current session, including its access JWTs', 'LogoutResponse', { secured: true, errors: [401, 403] }),
        description: 'Other devices stay signed in. A revoked or expired session returns 401 on subsequent calls.',
      } },
      '/api/v1/admin/users': {get:{
        ...operation('listAdminAccounts','ADMIN: List and filter account records','AdminAccountListResponse',{secured:true,errors:[401,403,422]}),
        tags:['Administration'],
        parameters:[
          {name:'page',in:'query',schema:{type:'integer',minimum:1,maximum:100000}},
          {name:'pageSize',in:'query',schema:{type:'integer',minimum:1,maximum:100}},
          {name:'q',in:'query',schema:{type:'string',minLength:1,maxLength:254}},
          {name:'userId',in:'query',schema:reference('DatabaseId')},
          {name:'role',in:'query',schema:role}, {name:'status',in:'query',schema:status},
        ],
      }},
      '/api/v1/admin/users/{userId}': {delete:{
        ...operation('deleteAdminAccount','ADMIN: Delete login identity and revoke sessions','AdminAccountDeleteResponse',{body:'AdminAccountDeleteRequest',secured:true,errors:[401,403,404,409,422]}),
        tags:['Administration'],parameters:[userId],
        description:'Removes the login identity and revokes sessions. Existing historical records remain linked by ID. Deletion requires a reason and is blocked while active commitments exist. The caller cannot delete their own account.',
      }},
      '/api/v1/admin/users/{userId}/status': { patch: {
        ...operation('setAccountStatus', 'ADMIN: block or unblock an account and revoke its sessions', 'AccountStatusResponse', {
          body: 'AccountStatusRequest', secured: true, errors: [401, 403, 404, 415, 422],
        }),
        tags: ['Administration'],
        parameters: [userId],
        description: 'Requires the current ADMIN role. A reason is mandatory. Cannot block your own account. '
          + 'Status, session revocation and audit history commit atomically. Repeating the same state is a safe no-op. '
          + 'Unblocking requires a new login; it never restores old tokens. Household approval and existing bookings stay intact.',
      } },
    },
    schemas: {
      AdminAccountListResponse:successSchema(object({
        page:{type:'integer',minimum:1},pageSize:{type:'integer',minimum:1},total:{type:'integer',minimum:0},
        items:{type:'array',items:object({
          id:reference('DatabaseId'),role,status,email:{...email,nullable:true},phone:{...phone,nullable:true},
          displayName:{type:'string',maxLength:150},householdId:{type:'string',nullable:true},
          createdAt:{type:'string',format:'date-time'},
        })},
      })),
      AdminAccountDeleteRequest:object({reason}),
      AdminAccountDeleteResponse:successSchema(object({
        user:object({id:reference('DatabaseId'),status:{type:'string',enum:['DELETED']}}),
        changed:{type:'boolean'},revokedSessionCount:{type:'integer',minimum:0},
      })),
      AccountStatusRequest: {
        type: 'object', additionalProperties: false, required: ['status', 'reason'],
        properties: { status: { type: 'string', enum: ['ACTIVE', 'BLOCKED'] }, reason: { type: 'string', minLength: 1, maxLength: 2000 } },
      },
      AccountStatusResponse: successSchema({
        type: 'object', additionalProperties: false, required: ['user', 'changed', 'revokedSessionCount'],
        properties: {
          user: {
            type: 'object', additionalProperties: false, required: ['id', 'role', 'status', 'disabledAt'],
            properties: {
              id: reference('DatabaseId'), role: { type: 'string', enum: ['CUSTOMER', 'HOUSEHOLD', 'ADMIN'] },
              status: { type: 'string', enum: ['ACTIVE', 'BLOCKED'] }, disabledAt: { type: 'string', format: 'date-time', nullable: true },
            },
          },
          changed: { type: 'boolean' }, revokedSessionCount: { type: 'integer', minimum: 0 },
        },
      }),
      RegisterRequest: {
        type: 'object', additionalProperties: false, required: ['email', 'password', 'displayName'],
        description: 'Public signup always creates CUSTOMER. role, status and household IDs are not accepted.',
        properties: {
          email, password: { type: 'string', format: 'password', minLength: 15, maxLength: 128, description: 'Not trimmed or normalized; spaces and Unicode are allowed.' },
          displayName: { type: 'string', minLength: 1, maxLength: 150 }, phone,
        },
      },
      LoginRequest: {
        type: 'object', additionalProperties: false, required: ['email', 'password'],
        properties: { email, password: { type: 'string', format: 'password', minLength: 1, maxLength: 128 } },
      },
      RefreshRequest: {
        type: 'object', additionalProperties: false, required: ['refreshToken'],
        properties: { refreshToken: { type: 'string', minLength: 43, maxLength: 43, pattern: '^[\\w-]{43}$' } },
      },
      AuthUser: {
        type: 'object', additionalProperties: false,
        required: ['id', 'email', 'phone', 'displayName', 'role', 'status'],
        properties: {
          id: reference('DatabaseId'), email, phone: { ...phone, nullable: true },
          displayName: { type: 'string', minLength: 1, maxLength: 150 },
          role: { type: 'string', enum: ['CUSTOMER', 'HOUSEHOLD', 'ADMIN'] }, status: { type: 'string', enum: ['ACTIVE'] },
        },
      },
      AuthResponse: successSchema({
        type: 'object', additionalProperties: false,
        required: ['user', 'accessToken', 'tokenType', 'expiresIn', 'refreshToken', 'refreshExpiresAt'],
        properties: {
          user: reference('AuthUser'), accessToken: { type: 'string', description: 'HS256 JWT; send as Authorization: Bearer <accessToken>.' },
          tokenType: { type: 'string', enum: ['Bearer'] }, expiresIn: { type: 'integer', minimum: 1, maximum: 900 },
          refreshToken: { type: 'string', minLength: 43, maxLength: 43, description: 'Opaque random token; only its SHA-256 hash is stored.' },
          refreshExpiresAt: { type: 'string', format: 'date-time' },
        },
      }),
      UpdateOwnProfile: {type:'object',additionalProperties:false,required:['displayName','phone'],properties:{displayName:{type:'string',minLength:1,maxLength:150},phone:{...phone,nullable:true}}},
      CurrentUserResponse: successSchema({
        type: 'object', additionalProperties: false, required: ['user'], properties: { user: reference('AuthUser') },
      }),
      LogoutResponse: successSchema({
        type: 'object', additionalProperties: false, required: ['loggedOut'], properties: { loggedOut: { type: 'boolean', enum: [true] } },
      }),
    },
  };
}
