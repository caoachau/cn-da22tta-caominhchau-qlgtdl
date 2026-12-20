# Quan hệ bộ demo

Sơ đồ hiển thị khóa thiết kế. ID DB phát sinh sau qua API. Chỉ một hiện thực hóa cho mỗi mã trong một run và mỗi slot phụ thuộc offer cùng hộ. Các file ảnh chính thức chưa tồn tại.

```mermaid
erDiagram
  AREA ||--o{ HOUSEHOLD : context
  AREA ||--o{ PLACE : context
  HOUSEHOLD ||--o{ PLACE : runs
  HOUSEHOLD ||--o{ PRODUCT : introduces
  HOUSEHOLD ||--o{ ARTICLE : writes
  PLACE ||--o{ ROOM : serves
  PLACE ||--o{ SERVICE : home_for
  SERVICE_CATEGORY ||--o{ SERVICE : classifies
  SERVICE ||--o{ OFFER : configures
  OFFER ||--o{ MENU_ITEM : embeds
  SERVICE ||--o{ SLOT : schedules
  PLACE ||--o{ SLOT : actual_location
  SLOT ||--o{ SLOT_OFFER : provides
  OFFER ||--o{ SLOT_OFFER : may_enable
  HOUSEHOLD ||--o{ RESOURCE : owns
  SLOT ||--o{ ASSIGNMENT : uses
  RESOURCE ||--o{ ASSIGNMENT : capacity
  ROOM o|--o{ BLOCK : blocked
  RESOURCE o|--o{ BLOCK : blocked
  HOUSEHOLD ||--o{ BOOKING_SCENARIO : serves
  CUSTOMER o|--o{ BOOKING_SCENARIO : orders
  BOOKING_SCENARIO ||--o{ BOOKING_ITEM : includes
  ROOM o|--o{ BOOKING_ITEM : night
  SLOT_OFFER o|--o{ BOOKING_ITEM : session
  BOOKING_SCENARIO ||--o| REVIEW_SCENARIO : eligible
  HOUSEHOLD ||--o{ MEDIA_SHOT : planned
  PLACE ||--o{ MEDIA_SHOT : planned
  ARTICLE ||--o{ MEDIA_SHOT : editorial
  BANNER ||--o{ MEDIA_SHOT : needs_url
```

Sau nạp: booking → reservation sets → items, và booking có con trỏ tập hiện tại. Payment intent, receipt, Ledger và outbound chỉ đến từ chuỗi hành động API Mock, không được biểu diễn thành hàng seed. Bài viết không upload ảnh ở phiên bản đang xét. Media shot là bảng công việc biên tập, không có bảng tương ứng trên API.
