# ERD dữ liệu du lịch cộng đồng

Sơ đồ tập trung vào catalogue, lịch và cam kết. Xem [khóa ngoại vật lý](../02_DATABASE_AND_RELATIONSHIPS.md) cho các khóa ghép và quy tắc khi xóa. Đường SLOT_OFFERS → BOOKING_ITEMS là liên kết nghiệp vụ theo slot + offer. Trường current_reservation_set_id trỏ tập hiện hành; content revision phân loại theo đúng một đối tượng. Địa phương nằm trong asset và JSON, món và phạm vi gói nằm trong offer.

```mermaid
erDiagram
  USERS ||--o| HOUSEHOLDS : owns
  HOUSEHOLDS ||--o{ PLACES : manages
  HOUSEHOLDS ||--o{ ROOMS : offers
  HOUSEHOLDS ||--o{ SERVICES : offers
  HOUSEHOLDS ||--o{ LOCAL_PRODUCTS : introduces
  HOUSEHOLDS ||--o{ CULTURAL_ARTICLES : authors
  HOUSEHOLDS ||--o{ RESOURCES : manages
  CATEGORIES ||--o{ SERVICES : classifies
  CATEGORIES o|--o{ LOCAL_PRODUCTS : classifies
  PLACES o|--o{ ROOMS : actual_venue
  PLACES o|--o{ SERVICES : default_venue
  PLACES o|--o{ SERVICE_SLOTS : actual_venue
  HOUSEHOLDS ||--o{ CONTENT_REVISIONS : profile
  PLACES ||--o{ CONTENT_REVISIONS : versioned
  ROOMS ||--o{ CONTENT_REVISIONS : versioned
  SERVICES ||--o{ CONTENT_REVISIONS : versioned
  LOCAL_PRODUCTS ||--o{ CONTENT_REVISIONS : versioned
  CULTURAL_ARTICLES ||--o{ CONTENT_REVISIONS : versioned
  CONTENT_REVISIONS ||--o{ REVISION_MEDIA : has
  SERVICES ||--o{ SERVICE_OFFERS : sells
  SERVICES ||--o{ SERVICE_SLOTS : schedules
  SERVICE_SLOTS ||--o{ SLOT_OFFERS : enables
  SERVICE_OFFERS ||--o{ SLOT_OFFERS : selectable
  SERVICE_SLOTS ||--o{ SLOT_RESOURCE_ASSIGNMENTS : allocates
  RESOURCES ||--o{ SLOT_RESOURCE_ASSIGNMENTS : applies
  SLOT_RESOURCE_ASSIGNMENTS ||--o{ SLOT_OFFER_RESOURCE_RULES : quota
  ROOMS o|--o{ AVAILABILITY_BLOCKS : temporarily_blocked
  RESOURCES o|--o{ AVAILABILITY_BLOCKS : temporarily_blocked
  USERS o|--o{ BOOKINGS : books
  HOUSEHOLDS ||--o{ BOOKINGS : accepts
  BOOKINGS ||--o{ RESERVATION_SETS : versions
  RESERVATION_SETS ||--o{ BOOKING_ITEMS : commits
  ROOMS o|--o{ BOOKING_ITEMS : room
  SLOT_OFFERS o|--o{ BOOKING_ITEMS : item_offer
  BOOKING_ITEMS ||--o{ ITEM_RESOURCE_USAGES : consumes
  BOOKINGS ||--o{ SCHEDULE_REQUESTS : requests
  BOOKINGS ||--o| BOOKING_FULFILLMENT : serves
  BOOKINGS ||--o| REVIEWS : completed_review
  BOOKINGS o|--o{ PAYMENT_CLAIMS : claims
  PAYMENT_CLAIMS ||--o{ PAYMENT_INTENTS : requests
  PAYMENT_INTENTS o|--o{ PAYMENT_RECEIPTS : reconciles
  BOOKINGS o|--o{ FINANCIAL_ENTRIES : direct_record
  FINANCE_BOOKS ||--o{ FINANCE_JOURNAL : ledger
  HOUSEHOLDS ||--o| COOPERATION_PROFILES : cooperation
  FINANCE_VOUCHERS ||--o{ FINANCE_VOUCHER_USES : usage
  BOOKINGS ||--o{ FINANCE_VOUCHER_USES : links
  USERS ||--o{ NOTIFICATIONS : receives
  CHAT_THREADS ||--o{ CHAT_MESSAGES : includes
  BOOKINGS o|--o{ COMPLAINTS : concerns
```