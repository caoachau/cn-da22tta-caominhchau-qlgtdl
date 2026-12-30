// Public messages are fixed here. Never construct an API message from SQL or input.
export const ERROR_DEFINITIONS = Object.freeze(Object.fromEntries(Object.entries({
  INVALID_JSON: [400, 'Request body must contain valid JSON'],
  INVALID_REQUEST: [400, 'Invalid request'],
  VALIDATION_ERROR: [422, 'Request validation failed'],
  UNAUTHENTICATED: [401, 'Authentication is required'],
  ACCOUNT_BLOCKED: [403, 'This account is blocked or disabled'],
  ACCOUNT_DELETED: [409, 'This account has been deleted'],
  ACCOUNT_HAS_COMMITMENTS: [409, 'Resolve active bookings and proposals before deleting this account'],
  LINK_AUTH_FAILED:[403,'Reauthentication failed'],
  LINK_UNAVAILABLE:[409,'Booking link is unavailable'],
  INVALID_CREDENTIALS: [401, 'Email or password is incorrect'],
  EMAIL_ALREADY_EXISTS: [409, 'An account with this email already exists'],
  FORBIDDEN: [403, 'You do not have permission to perform this action'],
  CORS_ORIGIN_DENIED: [403, 'Origin is not allowed'],
  HOUSEHOLD_NOT_APPROVED: [403, 'Household is not approved to accept new commitments'],
  HOUSEHOLD_ALREADY_EXISTS: [409, 'This account already owns a household profile'],
  HOUSEHOLD_PROFILE_INCOMPLETE: [422, 'Complete the household name, description, address, locality and contact phone before submitting'],
  CATEGORY_ALREADY_EXISTS: [409, 'A category with this kind and code already exists'],
  PLACE_PROFILE_INCOMPLETE: [422, 'Complete the place name, description, address and locality before submitting'],
  SERVICE_PROFILE_INCOMPLETE: [422, 'Complete the service name and description before submitting'],
  INVALID_SERVICE_CATEGORY: [422, 'Select an active SERVICE category'],
  SERVICE_PLACE_NOT_READY: [409, 'Select an available, visible and approved place owned by this household'],
  SERVICE_OFFER_INVALID: [422, 'Provide at least one complete active service offer with a clear scope of service'],
  SERVICE_OFFER_LIMIT: [409, 'A service can have at most 32 active offers'],
  OFFER_CONFIGURATION_LOCKED: [409, 'This selling method is under initial review or its pricing/participation mode is linked to a schedule; create a replacement offer'],
  CONTENT_MODERATED: [409, 'An administrator has temporarily hidden this content. Only an administrator can lift the restriction.'],
  ROOM_PROFILE_INCOMPLETE: [422, 'Complete the room name, description and lodging configuration before submitting'],
  ROOM_PLACE_NOT_READY: [409, 'Select an available, visible and approved place owned by this household'],
  ROOM_CONFIGURATION_LOCKED: [409, 'Room location, capacity and check-in/out times cannot change while active commitments remain'],
  NOT_FOUND: [404, 'Route or resource not found'],
  INVALID_STATE: [409, 'Action is not allowed in the current state'],
  CONTENT_DELETE_UNAVAILABLE: [409, 'Only drafts that have not been submitted or referenced can be deleted'],
  HOLD_EXPIRED: [409, 'The reservation hold has expired'],
  HOLD_WINDOW_TOO_SHORT: [409, 'The booking or payment window has closed for this schedule'],
  CANCELLATION_REQUEST_REQUIRED: [409, 'Submit a cancellation request and wait for the household to confirm'],
  CANCELLATION_PENDING: [409, 'A cancellation request is awaiting household confirmation'],
  SERVICE_ALREADY_STARTED: [409, 'Recorded service or resource handover requires outcome processing'],
  HOLD_LIMIT: [429, 'At most five unexpired booking holds are allowed per customer'],
  PRODUCT_NOT_FOR_SALE: [409, 'This product is unavailable for direct purchase'],
  PRODUCT_STOCK_LIMIT: [409, 'There is not enough stock to place this order'],
  PRODUCT_STOCK_COMMITTED: [409, 'Stock is already reserved for existing orders'],
  QUOTE_CHANGED: [409, 'Prices or terms have changed; request and accept a new quote'],
  VOUCHER_UNAVAILABLE: [409, 'Voucher is unavailable for this booking or its limit was reached'],
  FINANCIAL_CONFLICT: [409, 'The entry conflicts with receipts, refund obligations or previous reversals'],
  REFUND_POLICY_REQUIRED: [409, 'Đơn đã quyết toán. Cần xác định nguồn tiền hoàn và trách nhiệm chi trả trước khi xử lý.'],
  COOPERATION_INACTIVE: [409, 'Hộ dân hiện tạm dừng nhận đơn trực tuyến mới'],
  BOOKING_DISPUTED: [409, 'Đơn đang được xác minh phản ánh'],
  CHECK_IN_CODE_INVALID: [422, 'Mã xác thực không đúng'],
  CHECK_IN_CODE_EXPIRED: [409, 'Mã xác thực đã hết hạn hoặc đã được sử dụng'],
  REVIEW_ALREADY_EXISTS: [409, 'This booking already has a review'],
  STALE_VERSION: [409, 'The version is no longer current'],
  AVAILABILITY_CONFLICT: [409, 'The requested availability is no longer available'],
  PRIVATE_RESOURCES_REQUIRED: [409, 'Select an existing slot with assigned equipment'],
  SLOT_NOT_READY: [409, 'Open slots require published service offers, an available place and confirmed readiness'],
  MEAL_SELECTION_INVALID: [422, 'Choose an available meal option and at least one dish when ordering from the menu'],
  SLOT_START_IN_PAST: [422, 'The slot must start after the current time'],
  BOOKING_PAYMENT_UNAVAILABLE: [409, 'Bank transfer is temporarily unavailable for this booking'],
  CALENDAR_COMMITMENT_CONFLICT: [409, 'This change conflicts with active reservations or resource allocations'],
  RESOURCE_CODE_EXISTS: [409, 'A resource with this code already exists in this household'],
  IDEMPOTENCY_CONFLICT: [409, 'The idempotency key was used with different input'],
  PAYLOAD_TOO_LARGE: [413, 'Request body exceeds the size limit'],
  INVALID_IMAGE: [422, 'Select a valid, single-frame JPEG, PNG or WebP image up to 25 megapixels'],
  IMAGE_LIMIT: [409, 'A profile revision can have at most 12 images'],
  MEDIA_STORAGE_UNAVAILABLE: [503, 'Image storage is temporarily unavailable'],
  UNSUPPORTED_MEDIA_TYPE: [415, 'Request media type or encoding is not supported'],
  RATE_LIMITED: [429, 'Too many requests'],
  DATABASE_UNAVAILABLE: [503, 'Service is not ready'],
  DATABASE_BUSY: [503, 'The database is temporarily busy'],
  INTERNAL_ERROR: [500, 'Internal server error'],
}).map(([code, [status, message]]) => [code, Object.freeze({ status, message })])));

export class AppError extends Error {
  constructor(code, { details, cause, availability } = {}) {
    const definition = ERROR_DEFINITIONS[code];
    if (!Object.hasOwn(ERROR_DEFINITIONS, code)) throw new TypeError('Unknown application error code');
    super(definition.message, { cause });
    this.name = 'AppError';
    this.code = code;
    // Details are only for sanitized schema issues, never arbitrary driver errors.
    if (code === 'VALIDATION_ERROR') this.details = details;
    if (code === 'AVAILABILITY_CONFLICT' &&
        Number.isInteger(availability?.itemIndex) && availability.itemIndex >= 0 && availability.itemIndex < 20) {
      const { itemIndex, remainingCapacity, remainingUnits, reason } = availability;
      this.availability = { itemIndex };
      if (Number.isInteger(remainingCapacity) && remainingCapacity >= 0) {
        this.availability.remainingCapacity = remainingCapacity;
      }
      if (Number.isInteger(remainingUnits) && remainingUnits >= 0) this.availability.remainingUnits = remainingUnits;
      if (['FULL','EXCLUSIVE_BOOKED','EXCLUSIVE_UNAVAILABLE','GROUP_SIZE','RENTAL_UNAVAILABLE','EQUIPMENT_UNAVAILABLE',
        'ROOM_UNAVAILABLE','SERVICE_PAUSED','IN_PROGRESS','CLOSED'].includes(reason)) {
        this.availability.reason=reason;
      }
    }
  }
}

const parserErrors = Object.freeze({
  'entity.parse.failed': 'INVALID_JSON',
  'entity.too.large': 'PAYLOAD_TOO_LARGE',
  'encoding.unsupported': 'UNSUPPORTED_MEDIA_TYPE',
  'charset.unsupported': 'UNSUPPORTED_MEDIA_TYPE',
  'request.aborted': 'INVALID_REQUEST',
  'request.size.invalid': 'INVALID_REQUEST',
});

const databaseErrors = Object.freeze({
  DATABASE_ACQUIRE_TIMEOUT: 'DATABASE_BUSY',
  DATABASE_POOL_BUSY: 'DATABASE_BUSY',
  ER_LOCK_DEADLOCK: 'DATABASE_BUSY',
  ER_LOCK_WAIT_TIMEOUT: 'DATABASE_BUSY',
  PROTOCOL_SEQUENCE_TIMEOUT: 'DATABASE_BUSY',
  ETIMEDOUT: 'DATABASE_UNAVAILABLE',
  ECONNRESET: 'DATABASE_UNAVAILABLE',
  ECONNREFUSED: 'DATABASE_UNAVAILABLE',
  PROTOCOL_CONNECTION_LOST: 'DATABASE_UNAVAILABLE',
  ENOTFOUND: 'DATABASE_UNAVAILABLE',
  EAI_AGAIN: 'DATABASE_UNAVAILABLE',
});

export function normalizeError(error) {
  let code = 'INTERNAL_ERROR';
  if (error instanceof AppError && Object.hasOwn(ERROR_DEFINITIONS, error.code)) code = error.code;
  else if (Object.hasOwn(parserErrors, error?.type)) code = parserErrors[error.type];
  else if (error instanceof URIError) code = 'INVALID_REQUEST';
  else if (Object.hasOwn(databaseErrors, error?.code)) code = databaseErrors[error.code];

  const definition = ERROR_DEFINITIONS[code];
  return {
    status: definition.status,
    code,
    message: definition.message,
    ...(code === 'VALIDATION_ERROR' && error.details ? { details: error.details } : {}),
    ...(code === 'AVAILABILITY_CONFLICT' && error.availability ? { availability: error.availability } : {}),
  };
}
