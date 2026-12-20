# Từ điển trường dữ liệu

Bảng nhóm bổ sung các khóa JSON và chuẩn đầu vào. Phần SQL liệt kê đủ cột, kiểu, mặc định, khóa, ràng buộc phát sinh. Nhiều trạng thái là VARCHAR kèm CHECK hoặc giá trị dẫn xuất. Cột NOT NULL không đồng nghĩa người dùng phải nhập.

## Trường nghiệp vụ và quyền

Các đường API dưới đây tương đối với /api/v1. Đối chiếu request/response theo tên schema trong [OpenAPI](evidence/openapi.json).

| Nhóm | Bảng hoặc nguồn | Mục đích | Bắt buộc | Tùy chọn | API tiêu biểu | Màn hình | Quyền | Giới hạn UI hoặc trường nội bộ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Địa phương | Asset vietnam-addresses.json; details | Tỉnh → xã/phường/đặc khu, địa chỉ tự do | code/name tỉnh và cặp code/name xã trong asset | địa chỉ, địa phương, mapUrl, coordinates tại điểm | /public/places?locality=; API ghi hồ sơ/điểm | Chọn địa phương, Hồ sơ, Điểm, Chỉ đường | Khách đọc, hộ sửa địa chỉ đúng hồ sơ/điểm, Admin duyệt phiên bản | Mã hành chính không lưu FK; khoảng cách chưa có |
| Tài khoản | users, auth_sessions, user_notification_preferences | Tài khoản, xác thực, quyền | email VARCHAR, displayName, password 15–128 khi đăng ký | phone, tùy chọn thông báo | /auth/register, /auth/login, /auth/me, /admin/users | Đăng nhập, Cá nhân, Tài khoản Admin | Vãng lai đọc public. Người dùng tự sửa; Admin quản lý. Duyệt hộ gán HOUSEHOLD | Password hash, token, thông tin phiên không hiện |
| Hồ sơ hộ | households, content_revisions | Chủ thể cung cấp; bản công bố riêng từng phiên bản | title; gửi cần body, address, locality, contactPhone | aliases, mapUrl, Zalo, businessPlan, introductionSections, initialPlaceName | /households, /households/me/submissions, /admin/household-applications, /public/households | Mở hồ sơ, xét duyệt, trang hộ công khai | Khách có tài khoản mở hồ sơ; chủ hộ sửa/gửi; Admin duyệt | Kế hoạch kinh doanh thuộc luồng duyệt; bí danh hỗ trợ tìm kiếm |
| Điểm phục vụ | places, content_revisions | Địa điểm đón khách thực tế | title; gửi duyệt cần body/address/locality | coordinates {latitude,longitude}, mapUrl, directions, contactPhone | /households/me/places, /admin/place-submissions, /public/places | Điểm phục vụ hộ/Admin, khách Điểm và Chỉ đường | Chủ hộ CRUD và gửi; Admin duyệt; khách đọc bản công bố | Tọa độ có thể đọc/chỉ đường; UI sửa dùng link bản đồ |
| Lưu trú | rooms, content_revisions | Phòng bán theo đêm; liên kết điểm | title, maxGuests, nightlyPriceVnd; khi công bố cần điểm hợp lệ | check-in/out mặc định 14:00/12:00, tiện nghi, nội quy, bao gồm/không gồm | /households/me/rooms, /admin/room-submissions, /public/rooms/{roomId}/availability | Lưu trú, Chọn lịch ở, xét duyệt phòng | Hộ chỉ sửa phòng thuộc hộ; Admin duyệt; khách đọc và đặt nếu còn trống | pricingToken và snapshot dùng nội bộ |
| Dịch vụ | services, content_revisions | Hoạt động theo điểm và suất phục vụ | title, categoryId, defaultDurationMinutes; gửi cần mô tả và điểm hợp lệ | initialOffer, extraOffers, điều kiện tham gia, ghi chú chuẩn bị | /households/me/services, /admin/service-submissions, /public/services | Dịch vụ hộ, duyệt, chi tiết khách | Hộ tạo/sửa/gửi; Admin duyệt; khách xem/đặt theo điều kiện | category_kind và token cấu trúc không phải trường nhập |
| Phân loại | categories | Danh mục gốc dùng chung | kind SERVICE/PRODUCT/CONTENT, code, name, isActive, reason | lọc kind/trạng thái | /public/categories, /admin/categories | Admin Phân loại nội dung, ô danh mục hộ và lọc khách | Admin viết, công khai đọc danh mục active | Không có quan hệ danh mục phân cấp trong bảng |
| Offer / giá | service_offers, slot_offers | Phương thức bán và giá hiện hành | name, participationMode, pricingType, giá VND, min/maxParticipants | terms, addons, mealMode; PER_UNIT có unitLabel/maxUnits/participantsPerUnit | /households/me/services/{id}/offers, /public/services/{id}/slots, /bookings/quote | Chọn phương thức bán, khách chọn giờ/người | Hộ cấu hình và cập nhật giá; Admin xem phiên bản cấu trúc; khách chỉ đọc cái đang mở | Token và quy tắc quy đổi đơn vị do Backend áp dụng |
| Gói kết hợp | services, service_offers | Gói theo một suất có giá cố định | service/offer, FIXED_PACKAGE, số khách tối thiểu/tối đa | required scope tùy quy trình duyệt; phần bao gồm/không gồm | /public/services?pricingType=FIXED_PACKAGE; router offer | Khách/hộ Gói kết hợp; Admin Dịch vụ | Theo quyền dịch vụ và offer | Không có thực thể package độc lập |
| Hạng mục trong gói | service_offers, booking_items | Văn bản gói; giỏ nhiều dòng giữ từng hạng mục | reservation set, kind ROOM/SERVICE và trường tương ứng khi xác nhận giỏ | addons_snapshot, requested_snapshot, preparations | /bookings/quote, /bookings, /households/me/bookings/{id} | Giỏ, chi tiết đơn | Khách chọn, hộ đọc/điều phối theo quyền | Chưa có danh sách cấu phần độc lập và trừ quota từng cấu phần gói |
| Sản phẩm địa phương | local_products, content_revisions, product_inquiries | Giới thiệu và hỏi hộ | title; khi gửi cần mô tả | categoryId, referencePriceVnd, priceUnit, ảnh | /households/me/products, /admin/product-submissions, /public/products | Đặc sản, Hỏi/Nhắn tin, Admin sản phẩm | Hộ tạo/sửa/gửi, Admin duyệt, khách đọc/trao đổi | Không có dữ liệu đơn mua, kho hay giao hàng |
| Thực đơn / món | service_offers.terms/addons, booking_items | MENU chọn món, HOST_CHOICE hộ tự lên món | key,name, giá, maxQuantity,isActive,resourceFree=true theo từng món | ghi chú kiêng/dị ứng khi đặt, snapshot món trong đơn | API offer, /public/services/{id}/slots, /bookings/quote | Ẩm thực hộ, khách Đặt món | Hộ quản lý offer, khách chọn dưới giới hạn, Admin duyệt cấu trúc | Không có kho món, món theo từng offer |
| Tài nguyên | resources, slot_resource_assignments, slot_offer_resource_rules, item_resource_usages, resource_handovers | Đồ dùng/quota và bàn giao | code,name,type SINGLE/POOL,totalQuantity | sức chứa mỗi đơn vị, liên hệ nguồn, ghi chú/thời gian đệm | /households/me/calendar/resources, /households/me/calendar/slots, fulfillment | Đồ dùng, Lịch, kết quả phục vụ | Chủ hộ viết và đọc dữ liệu thuộc hộ, Admin kiểm tra theo chức năng | Chi tiết quota theo item không công khai |
| Lịch và sức chứa | service_slots, slot_offers, availability_blocks | Lịch bán, lịch chặn, giá/sức chứa theo suất | serviceId, startsAt, endsAt, personCapacity; block chọn một resource/phòng | placeId, ghi chú, visibility, readiness, offer enabled/giá override | /households/me/calendar/slots; /households/me/calendar/blocks; /public/services/{id}/slots | Lịch, Lịch mở bán, Lịch chặn, Chọn giờ | Hộ tự xác nhận sẵn sàng và mở bán; khách đọc slot đủ điều kiện | UI lấy tổng chiếm dụng, không tách mọi nguồn giữ/đặt |
| Hình ảnh | revision_media | Ảnh bản duyệt, bìa, avatar | revisionId, provider, objectKey, sizeBytes, MIME do upload tạo | caption DB, sắp xếp, chọn bìa và avatar | /households/me/{nhóm}/{id}/images, /public/{nhóm}/{id}/images, /media/{key} | Hình ảnh hồ sơ, gallery khách, preview Admin | Hộ upload bản của mình, Admin xem phiên bản được xét, khách đọc ảnh công khai | Chưa có trường bản quyền chuẩn hay trình sửa caption chung |
| Bài viết | cultural_articles, content_revisions | Câu chuyện, văn hóa, hướng dẫn đọc | title/body/contentKind khi gửi | categoryId, ảnh và thông tin chương trình theo schema | /households/me/articles, /admin/article-submissions, /public/articles | Quản lý Bài viết, Khám phá, Admin Bài viết địa phương | Hộ soạn; Admin duyệt; khách đọc bản công khai | EXPERIENCE_GUIDE là loại bài đọc, không là tour có người hướng dẫn |
| Banner | customer_home_banners | Quảng bá, lịch hiển thị | title, imageUrl, target theo schema | body, displayOrder, active, startsAt/endsAt | /admin/home-banners, /public/home-banners | Banner Khám phá và hero khách | Admin CRUD, khách đọc trong cửa sổ hiển thị | Version dùng chống ghi đè; URL có thể ngoài hệ thống |
| Đánh giá | reviews | Khách đánh giá hoàn thành, hộ phản hồi, Admin duyệt cả hai | rating, booking, lý do/token khi kiểm duyệt | comment, replyText, moderation fields | /bookings/{bookingId}/review, /households/me/reviews, /admin/reviews, /public/households/{id}/reviews | Đánh giá khách/hộ, Admin Đặt chỗ và sổ tiền | Khách đủ điều kiện gửi; hộ trả lời đánh giá thuộc hộ; Admin duyệt riêng | Lý do và người kiểm duyệt không công khai |
| Đơn đặt | bookings, booking_items, reservation_sets, schedule_requests, booking_proposals, booking_adjustments, booking_fulfillment, fulfillment_events | Đơn trực tuyến/trực tiếp, giữ chỗ, phục vụ và điều chỉnh | householdId/items/contact, quote token/idempotency key theo lệnh | voucher, addons, ghi chú, channel, lý do đổi/hủy/kết quả | /bookings/quote, /bookings, /households/me/bookings, /admin/bookings | Giỏ, Chuyến đi, Đơn đặt, chi tiết | Khách đọc đơn mình; hộ xử lý đơn thuộc hộ; Admin đối chiếu trong quyền | Snapshot và ID chống gửi lặp dùng nội bộ; trạng thái hiển thị có dẫn xuất |
| Thanh toán | payment_claims, payment_intents, payment_receipts, finance_books, finance_journal, finance_settlements, finance_outbound_orders, financial_entries; các bảng demo legacy | Tách sổ trực tiếp và Mock platform, quyết toán | claim/intent, số tiền VND, idempotency theo lệnh | tham chiếu, chính sách, nguồn, xử lý hoàn/giải ngân | /bookings/{id}/payment-attempts, /admin/finance/receipts, /admin/bookings/{id}/finance-ledger | Thanh toán, Tiền và kinh doanh, Admin Tài chính | Khách chỉ thấy chứng từ được cấp; hộ ghi trực tiếp; Admin Mock, ưu tiên đối soát | Thông tin ngân hàng và mã xác minh không xuất công khai |
| Hợp tác | cooperation_profiles, cooperation_terms, cooperation_agreements, cooperation_invoices, cooperation_fee_months | Điều khoản, phí định kỳ, tài khoản nhận tiền | termsId, kỳ hóa đơn, thông tin hợp lệ theo lệnh | payout verification, ngày hiệu lực/hoạt động | /households/me/cooperation, /admin/cooperation, /admin/finance/demo-fees/{id} | Hợp tác và gia hạn hộ/Admin | Hộ cập nhật phần mình, Admin xác minh và kiểm soát | operation_status tách từ trạng thái hiệu lực suy ra, dữ liệu ngân hàng được bảo vệ |
| Báo cáo | finance_platform_expenses, household_expenses, bookings, financial_entries, finance_journal, payment_receipts | Tổng hợp theo kỳ, nguồn, CSV/chứng từ | kỳ theo từng endpoint, vai hợp lệ | lọc nguồn/hộ, ghi chú chi | /admin/finance/report(.csv), API household outbound, report workspace | Báo cáo/chứng từ Admin, Tiền và kinh doanh hộ | Admin xem theo quyền vận hành, hộ xem số liệu thuộc hộ | Số tổng hợp tính trong truy vấn, không phải trường nhập tay |
| Thông báo | notifications, user_notification_preferences | Thông tin và điều hướng theo người nhận | userId, eventKey/type, title/body do Backend tạo | navigation, readAt, preferences | /notifications, /notifications/{id}/read, /notifications/read-all | Chuông Flutter, quầy duyệt Admin riêng | Người nhận xem/đánh dấu; Admin quầy duyệt theo quyền | Không hiển thị navigation JSON/event key |
| Tin nhắn | chat_threads, chat_messages | Trao đổi theo ngữ cảnh | kind/id khi mở thread; body hợp lệ khi gửi | ảnh đính kèm, con trỏ đã đọc | /chat/threads, /chat/threads/{id}/messages | Tin nhắn, mở từ đơn/nội dung | Khách/hộ có quyền đúng ngữ cảnh | Con trỏ đọc/ID nội bộ |
| Phản ánh | complaints, booking_disputes, booking_obligation_decisions | Phản ánh nền tảng và tranh chấp | đối tượng, chủ đề, mô tả, loại theo API | booking/item, giải pháp, ghi chú xử lý | /complaints, /admin/complaints, /admin/finance/fulfillment-queue | Gửi phản ánh, Admin Phản ánh/Tranh chấp | Khách gửi; hộ xử lý phần được phép; Admin xử lý phạm vi quản trị | Một số bằng chứng chỉ vai được phép nhìn |
| Voucher | finance_vouchers, finance_voucher_uses | Giảm giá theo sponsor và quy tắc hiện tại | code, sponsor, kind, value, cửa sổ theo schema | household scope, max discount, minimum, budget, use limit | /households/me/finance/vouchers, /admin/finance/vouchers, /bookings/quote | Mã ưu đãi trong giỏ, Voucher hộ/Admin | Hộ và Admin tạo theo phạm vi tài trợ, khách áp khi đủ điều kiện | Ledger, usage và quyền hưởng không là dữ liệu tự sửa |

[Bảng trạng thái, dữ liệu dẫn xuất và enum](evidence/domain-states.md).

## Các cột MySQL theo bảng

### activity_events

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | YES | — | MUL | — |
| booking_id | bigint unsigned | YES | — | MUL | — |
| actor_user_id | bigint unsigned | YES | — | MUL | — |
| actor_type | varchar(16) | NO | — | — | — |
| event_type | varchar(32) | NO | — | — | — |
| entity_type | varchar(80) | NO | — | MUL | — |
| entity_id | bigint unsigned | NO | — | — | — |
| from_status | varchar(32) | YES | — | — | — |
| to_status | varchar(32) | YES | — | — | — |
| before_data | json | YES | — | — | — |
| after_data | json | YES | — | — | — |
| reason | varchar(2000) | YES | — | — | — |
| caused_by_event_id | bigint unsigned | YES | — | MUL | — |
| correlation_id | varchar(100) | NO | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### auth_sessions

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| user_id | bigint unsigned | NO | — | MUL | — |
| token_hash | binary(32) | NO | — | UNI | — |
| expires_at | datetime(6) | NO | — | — | — |
| revoked_at | datetime(6) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### availability_blocks

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | — | — |
| room_id | bigint unsigned | YES | — | MUL | — |
| resource_id | bigint unsigned | YES | — | MUL | — |
| starts_at | datetime(6) | NO | — | — | — |
| ends_at | datetime(6) | YES | — | — | — |
| quantity | int unsigned | NO | — | — | — |
| reason | varchar(1000) | NO | — | — | — |
| created_by | bigint unsigned | NO | — | MUL | — |
| released_at | datetime(6) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### booking_adjustments

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| claim_id | bigint unsigned | NO | — | PRI | — |
| booking_id | bigint unsigned | NO | — | MUL | — |
| proposal_id | bigint unsigned | NO | — | UNI | — |
| old_set_id | bigint unsigned | NO | — | MUL | — |
| new_set_id | bigint unsigned | NO | — | MUL | — |
| accepted_by | bigint unsigned | NO | — | MUL | — |
| accepted_at | datetime(6) | NO | — | — | — |
| status | varchar(16) | NO | WAITING_PAYMENT | — | — |
| resolved_at | datetime(6) | YES | — | — | — |

### booking_demo_payment_transactions

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| intent_id | bigint unsigned | NO | — | MUL | — |
| request_key | varchar(100) | NO | — | — | — |
| recorded_by | bigint unsigned | NO | — | MUL | — |
| received_vnd | decimal(15,0) | NO | — | — | — |
| applied_vnd | decimal(15,0) | NO | — | — | — |
| received_at | datetime(6) | NO | — | — | — |

### booking_disputes

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| complaint_id | bigint unsigned | NO | — | PRI | — |
| booking_id | bigint unsigned | NO | — | MUL | — |
| item_id | bigint unsigned | YES | — | MUL | — |
| issue_type | varchar(24) | NO | — | — | — |
| requested_resolution | varchar(1000) | NO | — | — | — |
| book_id | bigint unsigned | YES | — | MUL | — |
| locked_funds | json | NO | — | — | — |
| response_text | varchar(2000) | YES | — | — | — |
| response_by | bigint unsigned | YES | — | MUL | — |
| response_at | datetime(6) | YES | — | — | — |
| decision | varchar(24) | YES | — | — | — |

### booking_fulfillment

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| booking_id | bigint unsigned | NO | — | PRI | — |
| reservation_set_id | bigint unsigned | NO | — | MUL | — |
| code_digest | char(64) | YES | — | — | — |
| code_expires_at | datetime(6) | YES | — | — | — |
| attempts | tinyint unsigned | NO | 0 | — | — |
| checked_in_at | datetime(6) | YES | — | — | — |
| checked_in_by | bigint unsigned | YES | — | MUL | — |
| arrival_method | varchar(12) | YES | — | — | — |
| customer_confirmed_at | datetime(6) | YES | — | — | — |
| household_confirmed_at | datetime(6) | YES | — | — | — |
| completion_method | varchar(24) | YES | — | — | — |
| review_reason | varchar(32) | YES | — | — | — |
| reminded_hours | tinyint unsigned | NO | 0 | — | — |
| start_reminded_at | datetime(6) | YES | — | — | — |
| review_opened_at | datetime(6) | YES | — | MUL | — |
| no_show_at | datetime(6) | YES | — | — | — |
| no_show_reply_due | datetime(6) | YES | — | — | — |
| no_show_resolved_at | datetime(6) | YES | — | — | — |

### booking_items

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | — | — |
| reservation_set_id | bigint unsigned | NO | — | MUL | — |
| kind | varchar(16) | NO | — | — | — |
| room_id | bigint unsigned | YES | — | MUL | — |
| service_id | bigint unsigned | YES | — | — | — |
| offer_id | bigint unsigned | YES | — | MUL | — |
| slot_id | bigint unsigned | YES | — | MUL | — |
| participant_count | int unsigned | NO | — | — | — |
| quantity | decimal(12,4) | NO | — | — | — |
| pricing_type | varchar(32) | NO | — | — | — |
| is_exclusive | tinyint unsigned | NO | 0 | — | — |
| check_in_date | date | YES | — | — | — |
| check_out_date | date | YES | — | — | — |
| starts_at | datetime(6) | NO | — | — | — |
| ends_at | datetime(6) | NO | — | — | — |
| unit_price_vnd | decimal(15,0) | NO | — | — | — |
| base_amount_vnd | decimal(15,0) | NO | — | — | — |
| addons_amount_vnd | decimal(15,0) | NO | 0 | — | — |
| total_vnd | decimal(16,0) | YES | — | — STORED GENERATED | (`base_amount_vnd` + `addons_amount_vnd`) |
| snapshot | json | NO | — | — | — |
| addons_snapshot | json | NO | json_array() | — DEFAULT_GENERATED | — |
| occupied_starts_at | datetime(6) | YES | — | — | — |
| occupied_ends_at | datetime(6) | YES | — | — | — |
| released_at | datetime(6) | YES | — | — | — |
| outcome | varchar(32) | NO | UNRESOLVED | — | — |
| reason_code | varchar(32) | YES | — | — | — |
| outcome_detail | json | YES | — | — | — |
| actual_ended_at | datetime(6) | YES | — | — | — |
| outcome_recorded_by | bigint unsigned | YES | — | MUL | — |
| outcome_recorded_at | datetime(6) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| source_item_id | bigint unsigned | YES | — | MUL | — |
| requested_snapshot | json | YES | — | — | — |
| preparations | json | NO | json_array() | — DEFAULT_GENERATED | — |
| actual_participant_count | int unsigned | YES | — | — | — |
| actual_served_quantity | decimal(12,4) | YES | — | — | — |
| actual_served_unit | varchar(60) | YES | — | — | — |

### booking_obligation_decisions

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| booking_id | bigint unsigned | NO | — | MUL | — |
| book_id | bigint unsigned | YES | — | MUL | — |
| actor_id | bigint unsigned | YES | — | MUL | — |
| decision_key | varchar(90) | NO | — | — | — |
| cause | varchar(24) | NO | — | — | — |
| basis_at | datetime(6) | NO | — | — | — |
| refund_vnd | decimal(15,0) | NO | — | — | — |
| compensation_vnd | decimal(15,0) | NO | — | — | — |
| details | json | NO | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### booking_payment_intents

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| booking_id | bigint unsigned | NO | — | MUL | — |
| purpose | varchar(20) | NO | — | — | — |
| reference_code | char(27) | NO | — | UNI | — |
| required_vnd | decimal(15,0) | NO | — | — | — |
| expires_at | datetime(6) | NO | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### booking_proposals

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | — | — |
| request_id | bigint unsigned | NO | — | MUL | — |
| version | int unsigned | NO | — | — | — |
| created_by | bigint unsigned | NO | — | MUL | — |
| status | varchar(32) | NO | DRAFT | MUL | — |
| sent_at | datetime(6) | YES | — | — | — |
| expires_at | datetime(6) | YES | — | — | — |
| accepted_at | datetime(6) | YES | — | — | — |
| total_vnd | decimal(15,0) | NO | — | — | — |
| terms_snapshot | json | NO | — | — | — |
| active_request_id | bigint unsigned | YES | — | UNI STORED GENERATED | (case when (`status` = _utf8mb4\'SENT\') then `request_id` else NULL end) |
| accepted_request_id | bigint unsigned | YES | — | UNI STORED GENERATED | (case when (`status` = _utf8mb4\'ACCEPTED\') then `request_id` else NULL end) |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| booking_id | bigint unsigned | YES | — | — | — |
| acceptance_evidence | json | YES | — | — | — |

### bookings

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| booking_code | varchar(40) | NO | — | UNI | — |
| customer_user_id | bigint unsigned | YES | — | MUL | — |
| created_by | bigint unsigned | NO | — | MUL | — |
| source | varchar(32) | NO | — | — | — |
| offline_channel | varchar(40) | YES | — | — | — |
| accepted_proposal_id | bigint unsigned | YES | — | UNI | — |
| schedule_request_id | bigint unsigned | YES | — | UNI | — |
| status | varchar(32) | NO | — | MUL | — |
| contact_name | varchar(150) | NO | — | — | — |
| contact_phone | varchar(32) | NO | — | — | — |
| contact_email | varchar(254) | YES | — | — | — |
| check_in_date | date | YES | — | — | — |
| check_out_date | date | YES | — | — | — |
| first_starts_at | datetime(6) | NO | — | — | — |
| last_ends_at | datetime(6) | NO | — | — | — |
| total_vnd | decimal(15,0) | NO | — | — | — |
| terms_snapshot | json | NO | — | — | — |
| hold_expires_at | datetime(6) | YES | — | — | — |
| confirmed_at | datetime(6) | YES | — | — | — |
| closed_at | datetime(6) | YES | — | — | — |
| closed_reason | varchar(2000) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| current_reservation_set_id | bigint unsigned | YES | — | MUL | — |
| financial_resolution | json | YES | — | — | — |

### categories

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| kind | varchar(16) | NO | — | MUL | — |
| code | varchar(50) | NO | — | — | — |
| name | varchar(150) | NO | — | — | — |
| is_active | tinyint unsigned | NO | 1 | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### chat_messages

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| thread_id | bigint unsigned | NO | — | MUL | — |
| sender_user_id | bigint unsigned | NO | — | MUL | — |
| client_key | char(36) | NO | — | — | — |
| payload_hash | char(64) | NO | — | — | — |
| body | varchar(4000) | YES | — | — | — |
| object_key | varchar(80) | YES | — | — | — |
| storage_provider | varchar(16) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### chat_threads

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| customer_user_id | bigint unsigned | NO | — | MUL | — |
| context_kind | varchar(16) | NO | — | — | — |
| context_id | bigint unsigned | NO | — | — | — |
| context_title | varchar(200) | NO | — | — | — |
| last_message_id | bigint unsigned | NO | 0 | — | — |
| host_read_id | bigint unsigned | NO | 0 | — | — |
| customer_read_id | bigint unsigned | NO | 0 | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### complaints

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | YES | — | MUL | — |
| booking_id | bigint unsigned | YES | — | MUL | — |
| reported_by | bigint unsigned | NO | — | MUL | — |
| subject | varchar(200) | NO | — | — | — |
| description | varchar(4000) | NO | — | — | — |
| status | varchar(32) | NO | OPEN | MUL | — |
| handled_by | bigint unsigned | YES | — | MUL | — |
| resolution_note | varchar(2000) | YES | — | — | — |
| resolved_at | datetime(6) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| feedback_kind | varchar(16) | NO | COMPLAINT | — | — |
| item_id | bigint unsigned | YES | — | MUL | — |

### content_revisions

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| content_type | varchar(32) | NO | — | — | — |
| household_profile_id | bigint unsigned | YES | — | MUL | — |
| room_id | bigint unsigned | YES | — | MUL | — |
| service_id | bigint unsigned | YES | — | MUL | — |
| product_id | bigint unsigned | YES | — | MUL | — |
| article_id | bigint unsigned | YES | — | MUL | — |
| version | int unsigned | NO | — | — | — |
| title | varchar(200) | NO | — | — | — |
| body | longtext | NO | — | — | — |
| details | json | NO | — | — | — |
| schema_version | int unsigned | NO | — | — | — |
| status | varchar(32) | NO | DRAFT | MUL | — |
| submitted_by | bigint unsigned | NO | — | MUL | — |
| submitted_at | datetime(6) | YES | — | — | — |
| reviewed_by | bigint unsigned | YES | — | MUL | — |
| reviewed_at | datetime(6) | YES | — | — | — |
| review_note | varchar(2000) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| place_id | bigint unsigned | YES | — | MUL | — |

### cooperation_agreements

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| terms_id | bigint unsigned | NO | — | MUL | — |
| policy_id | bigint unsigned | NO | — | MUL | — |
| accepted_by | bigint unsigned | NO | — | MUL | — |
| accepted_at | datetime(6) | NO | — | — | — |
| ends_at | datetime(6) | NO | — | — | — |
| body_snapshot | text | NO | — | — | — |

### cooperation_fee_months

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| claim_id | bigint unsigned | NO | — | MUL | — |
| month_no | tinyint unsigned | NO | — | — | — |
| amount_vnd | decimal(15,0) | NO | — | — | — |
| anchor_day | tinyint unsigned | NO | — | — | — |
| starts_at | datetime(6) | NO | — | — | — |
| ends_at | datetime(6) | NO | — | — | — |
| recognized_at | datetime(6) | YES | — | MUL | — |

### cooperation_invoices

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| claim_id | bigint unsigned | NO | — | PRI | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| agreement_id | bigint unsigned | NO | — | MUL | — |
| term_months | tinyint unsigned | NO | — | — | — |
| monthly_fee_vnd | decimal(15,0) | NO | — | — | — |
| paid_at | datetime(6) | YES | — | — | — |

### cooperation_profiles

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| household_id | bigint unsigned | NO | — | PRI | — |
| operation_status | varchar(12) | NO | NORMAL | — | — |
| payout_bank | varchar(60) | YES | — | — | — |
| payout_last4 | char(4) | YES | — | — | — |
| payout_cipher | varchar(512) | YES | — | — | — |
| payout_version | int unsigned | NO | 0 | — | — |
| payout_verified_by | bigint unsigned | YES | — | MUL | — |
| payout_verified_at | datetime(6) | YES | — | — | — |

### cooperation_terms

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| source | varchar(20) | NO | — | MUL | — |
| effective_at | datetime(6) | NO | — | — | — |
| body | text | NO | — | — | — |
| created_by | bigint unsigned | YES | — | MUL | — |

### cultural_articles

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | YES | — | MUL | — |
| author_user_id | bigint unsigned | NO | — | MUL | — |
| slug | varchar(180) | NO | — | UNI | — |
| visibility | varchar(32) | NO | VISIBLE | — | — |
| published_revision_id | bigint unsigned | YES | — | MUL | — |
| archived_at | datetime(6) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| content_kind | varchar(32) | NO | CULTURE | — | — |
| category_id | bigint unsigned | YES | — | MUL | — |
| category_kind | varchar(16) | NO | CONTENT | — | — |

### customer_home_banners

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| title | varchar(100) | NO | — | — | — |
| body | varchar(220) | NO | — | — | — |
| image_url | varchar(2048) | NO | — | — | — |
| target | varchar(16) | NO | — | — | — |
| display_order | smallint unsigned | NO | 0 | — | — |
| is_active | tinyint(1) | NO | 0 | MUL | — |
| starts_at | datetime(6) | YES | — | — | — |
| ends_at | datetime(6) | YES | — | — | — |
| version | int unsigned | NO | 1 | — | — |

### deposit_credit_movements

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| credit_id | bigint unsigned | NO | — | MUL | — |
| booking_id | bigint unsigned | NO | — | MUL | — |
| movement_kind | varchar(16) | NO | — | — | — |
| amount_vnd | decimal(15,0) | NO | — | — | — |
| restores_movement_id | bigint unsigned | YES | — | MUL | — |
| origin_kind | varchar(16) | YES | — | — STORED GENERATED | (case when (`restores_movement_id` is not null) then _utf8mb4\'APPLY\' else NULL end) |
| occurred_at | datetime(6) | NO | — | — | — |
| recorded_by | bigint unsigned | NO | — | MUL | — |
| consent_snapshot | json | NO | — | — | — |
| reason | varchar(2000) | NO | — | — | — |
| operation_key | varchar(100) | NO | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### deposit_credits

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| credit_code | varchar(40) | NO | — | UNI | — |
| source_receipt_id | bigint unsigned | NO | — | MUL | — |
| source_booking_id | bigint unsigned | NO | — | MUL | — |
| source_type | varchar(32) | NO | RECEIPT | — | — |
| source_purpose | varchar(16) | NO | DEPOSIT | — | — |
| customer_user_id | bigint unsigned | YES | — | MUL | — |
| beneficiary_snapshot | json | NO | — | — | — |
| amount_vnd | decimal(15,0) | NO | — | — | — |
| agreed_at | datetime(6) | NO | — | — | — |
| expires_at | datetime(6) | YES | — | — | — |
| no_expiry_agreed | tinyint unsigned | NO | 0 | — | — |
| terms_snapshot | json | NO | — | — | — |
| status | varchar(16) | NO | ACTIVE | — | — |
| recorded_by | bigint unsigned | NO | — | MUL | — |
| operation_key | varchar(100) | NO | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### finance_books

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| booking_id | bigint unsigned | YES | — | MUL | — |
| source | varchar(20) | NO | — | MUL | — |
| subject_ref | varchar(40) | NO | — | — | — |
| policy_id | bigint unsigned | YES | — | MUL | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| household_id | bigint unsigned | YES | — | MUL | — |

### finance_debt_claims

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| claim_id | bigint unsigned | NO | — | PRI | — |
| booking_id | bigint unsigned | NO | — | MUL | — |

### finance_debt_movements

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| book_id | bigint unsigned | NO | — | MUL | — |
| reference_code | varchar(90) | NO | — | — | — |
| kind | varchar(12) | NO | — | — | — |
| amount_vnd | decimal(15,0) | NO | — | — | — |
| replenished_vnd | decimal(15,0) | NO | — | — | — |
| reason | varchar(2000) | NO | — | — | — |
| actor_id | bigint unsigned | NO | — | MUL | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### finance_debt_offset_consents

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| booking_id | bigint unsigned | NO | — | MUL | — |
| earning_booking_id | bigint unsigned | NO | — | MUL | — |
| amount_vnd | decimal(15,0) | NO | — | — | — |
| reason | varchar(2000) | NO | — | — | — |
| actor_id | bigint unsigned | NO | — | MUL | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| used_at | datetime(6) | YES | — | — | — |

### finance_journal

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| book_id | bigint unsigned | NO | — | MUL | — |
| event_key | varchar(100) | NO | — | — | — |
| from_account | varchar(24) | NO | — | — | — |
| to_account | varchar(24) | NO | — | — | — |
| amount_vnd | decimal(15,0) | NO | — | — | — |
| source_reference | varchar(100) | NO | — | — | — |
| reason | varchar(300) | NO | — | — | — |
| actor_user_id | bigint unsigned | YES | — | MUL | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### finance_mock_outbound_transfers

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| order_id | bigint unsigned | NO | — | PRI | — |
| reference_code | varchar(80) | NO | — | UNI | — |
| outcome | varchar(12) | NO | — | — | — |
| amount_vnd | decimal(15,0) | NO | — | — | — |
| recipient_hash | char(64) | NO | — | — | — |
| recorded_by | bigint unsigned | NO | — | MUL | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### finance_outbound_events

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| order_id | bigint unsigned | NO | — | MUL | — |
| actor_id | bigint unsigned | YES | — | MUL | — |
| event_type | varchar(25) | NO | — | — | — |
| reason | varchar(2000) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### finance_outbound_lines

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| order_id | bigint unsigned | NO | — | PRI | — |
| book_id | bigint unsigned | NO | — | PRI | — |
| booking_id | bigint unsigned | NO | — | MUL | — |
| reservation_id | bigint unsigned | NO | — | UNI | — |
| settlement_id | bigint unsigned | YES | — | — | — |
| amount_vnd | decimal(15,0) | NO | — | — | — |
| obligations | json | NO | — | — | — |

### finance_outbound_orders

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| code | varchar(32) | NO | — | UNI | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| source | varchar(20) | NO | — | — | — |
| kind | varchar(8) | NO | — | — | — |
| status | varchar(20) | NO | — | MUL | — |
| amount_vnd | decimal(15,0) | NO | — | — | — |
| recipient_sealed | varbinary(2048) | NO | — | — | — |
| recipient_version | int unsigned | NO | — | — | — |
| recipient_hash | char(64) | NO | — | — | — |
| recipient_last4 | varchar(4) | NO | — | — | — |
| request_key | varchar(100) | NO | — | — | — |
| request_hash | char(64) | NO | — | — | — |
| due_at | datetime(6) | NO | — | — | — |
| claimed_by | bigint unsigned | YES | — | MUL | — |
| claimed_at | datetime(6) | YES | — | — | — |
| created_by | bigint unsigned | NO | — | MUL | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### finance_platform_expense_events

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| expense_id | bigint unsigned | NO | — | MUL | — |
| kind | varchar(12) | NO | — | — | — |
| reason | varchar(2000) | NO | — | — | — |
| actor_id | bigint unsigned | NO | — | MUL | — |
| occurred_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### finance_platform_expenses

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| source | varchar(20) | NO | — | MUL | — |
| category | varchar(24) | NO | — | — | — |
| amount_vnd | decimal(15,0) | NO | — | — | — |
| incurred_at | datetime(6) | NO | — | — | — |
| description | varchar(300) | NO | — | — | — |
| evidence | varchar(2000) | NO | — | — | — |
| actor_id | bigint unsigned | NO | — | MUL | — |
| request_key | varchar(100) | NO | — | — | — |
| request_hash | char(64) | NO | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### finance_policy_versions

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| source | varchar(20) | NO | — | MUL | — |
| effective_at | datetime(6) | NO | — | — | — |
| advance_percent | tinyint unsigned | NO | — | — | — |
| payment_minutes | smallint unsigned | NO | — | — | — |
| monthly_fee_vnd | decimal(15,0) | NO | — | — | — |
| transaction_fee_bps | smallint unsigned | NO | — | — | — |
| agreement_months | tinyint unsigned | NO | — | — | — |
| created_by | bigint unsigned | YES | — | MUL | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### finance_refund_recipients

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| booking_id | bigint unsigned | NO | — | PRI | — |
| version | int unsigned | NO | — | — | — |
| account_sealed | varbinary(2048) | NO | — | — | — |
| account_hash | char(64) | NO | — | — | — |
| last4 | varchar(4) | NO | — | — | — |
| user_id | bigint unsigned | NO | — | MUL | — |
| verified_by | bigint unsigned | YES | — | MUL | — |
| verified_at | datetime(6) | YES | — | — | — |
| verification_note | varchar(2000) | YES | — | — | — |

### finance_reservations

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| book_id | bigint unsigned | NO | — | MUL | — |
| kind | varchar(10) | NO | — | — | — |
| reservation_code | char(28) | NO | — | UNI | — |
| amount_vnd | decimal(15,0) | NO | — | — | — |
| request_key | varchar(100) | NO | — | — | — |
| request_hash | char(64) | NO | — | — | — |
| created_by | bigint unsigned | NO | — | MUL | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| released_by | bigint unsigned | YES | — | MUL | — |
| released_at | datetime(6) | YES | — | — | — |
| spent_at | datetime(6) | YES | — | — | — |

### finance_settlements

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| book_id | bigint unsigned | NO | — | MUL | — |
| booking_id | bigint unsigned | NO | — | MUL | — |
| reservation_set_id | bigint unsigned | NO | — | MUL | — |
| version | int unsigned | NO | — | — | — |
| request_key | varchar(100) | NO | — | — | — |
| request_hash | char(64) | NO | — | — | — |
| reason | varchar(2000) | NO | — | — | — |
| service_vnd | decimal(15,0) | NO | — | — | — |
| fee_bps | smallint unsigned | NO | — | — | — |
| fee_vnd | decimal(15,0) | NO | — | — | — |
| compensation_vnd | decimal(15,0) | NO | — | — | — |
| refund_vnd | decimal(15,0) | NO | — | — | — |
| debt_vnd | decimal(15,0) | NO | 0 | — | — |
| evidence | json | NO | — | — | — |
| created_by | bigint unsigned | NO | — | MUL | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### finance_voucher_uses

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| booking_id | bigint unsigned | NO | — | PRI | — |
| voucher_id | bigint unsigned | NO | — | MUL | — |
| reserved_vnd | decimal(15,0) | NO | — | — | — |
| spent_vnd | decimal(15,0) | NO | 0 | — | — |
| state | varchar(12) | NO | HELD | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### finance_vouchers

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| code | varchar(32) | NO | — | — | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| sponsor | varchar(12) | NO | — | — | — |
| kind | varchar(8) | NO | — | — | — |
| value_vnd | decimal(15,0) | NO | — | — | — |
| max_discount_vnd | decimal(15,0) | NO | — | — | — |
| minimum_vnd | decimal(15,0) | NO | — | — | — |
| budget_vnd | decimal(15,0) | NO | — | — | — |
| use_limit | int unsigned | NO | — | — | — |
| starts_at | datetime(6) | NO | — | — | — |
| ends_at | datetime(6) | NO | — | — | — |
| created_by | bigint unsigned | NO | — | MUL | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### financial_entries

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| booking_id | bigint unsigned | YES | — | MUL | — |
| entry_type | varchar(32) | NO | — | — | — |
| receipt_purpose | varchar(16) | YES | — | — | — |
| amount_vnd | decimal(15,0) | NO | — | — | — |
| payment_method | varchar(32) | YES | — | — | — |
| occurred_at | datetime(6) | NO | — | — | — |
| recorded_by | bigint unsigned | NO | — | MUL | — |
| agreement_id | bigint unsigned | YES | — | MUL | — |
| agreement_type | varchar(32) | YES | — | — STORED GENERATED | (case when (`agreement_id` is not null) then _utf8mb4\'REFUND_AGREEMENT\' else NULL end) |
| reverses_entry_id | bigint unsigned | YES | — | UNI | — |
| note | varchar(2000) | NO | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| deposit_credit_id | bigint unsigned | YES | — | MUL | — |
| external_reference | varchar(150) | YES | — | — | — |
| evidence | json | YES | — | — | — |

### fulfillment_events

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| booking_id | bigint unsigned | NO | — | MUL | — |
| item_id | bigint unsigned | YES | — | MUL | — |
| actor_id | bigint unsigned | YES | — | MUL | — |
| event_type | varchar(32) | NO | — | — | — |
| note | varchar(2000) | YES | — | — | — |
| details | json | YES | — | — | — |
| occurred_at | datetime(6) | NO | — | — | — |

### fulfillment_policies

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| effective_at | datetime(6) | NO | — | UNI | — |
| terms | json | NO | — | — | — |
| created_by | bigint unsigned | YES | — | MUL | — |

### household_expenses

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| recorded_by | bigint unsigned | NO | — | MUL | — |
| client_key | char(36) | NO | — | — | — |
| amount_vnd | decimal(15,0) | NO | — | — | — |
| description | varchar(200) | NO | — | — | — |
| occurred_on | date | NO | — | — | — |
| voided_at | datetime(6) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### households

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| owner_user_id | bigint unsigned | NO | — | UNI | — |
| code | varchar(40) | NO | — | UNI | — |
| approval_status | varchar(32) | NO | DRAFT | — | — |
| visibility | varchar(32) | NO | VISIBLE | — | — |
| published_revision_id | bigint unsigned | YES | — | MUL | — |
| archived_at | datetime(6) | YES | — | — | — |
| updated_at | datetime(6) | NO | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### idempotency_keys

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| actor_user_id | bigint unsigned | NO | — | MUL | — |
| action | varchar(80) | NO | — | — | — |
| idempotency_key | varchar(100) | NO | — | — | — |
| request_hash | binary(32) | NO | — | — | — |
| response_status | int unsigned | NO | — | — | — |
| response_body | json | NO | — | — | — |
| completed_at | datetime(6) | NO | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### item_resource_usages

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | — | — |
| slot_id | bigint unsigned | NO | — | — | — |
| item_id | bigint unsigned | NO | — | MUL | — |
| assignment_id | bigint unsigned | NO | — | MUL | — |
| quantity | int unsigned | NO | — | — | — |
| rule_snapshot | json | NO | — | — | — |

### local_products

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| category_id | bigint unsigned | YES | — | MUL | — |
| category_kind | varchar(16) | NO | PRODUCT | — | — |
| code | varchar(40) | NO | — | — | — |
| supply_status | varchar(32) | NO | AVAILABLE | — | — |
| reference_price_vnd | decimal(15,0) | YES | — | — | — |
| price_unit | varchar(60) | YES | — | — | — |
| visibility | varchar(32) | NO | VISIBLE | — | — |
| published_revision_id | bigint unsigned | YES | — | MUL | — |
| archived_at | datetime(6) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### notifications

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| user_id | bigint unsigned | NO | — | MUL | — |
| event_key | varchar(160) | NO | — | MUL | — |
| event_type | varchar(100) | NO | — | — | — |
| title | varchar(200) | NO | — | — | — |
| body | varchar(2000) | NO | — | — | — |
| navigation | json | NO | — | — | — |
| read_at | datetime(6) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### payment_claims

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| source | varchar(20) | NO | — | MUL | — |
| booking_id | bigint unsigned | YES | — | MUL | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| business_key | varchar(90) | NO | — | — | — |
| purpose | varchar(24) | NO | — | — | — |
| amount_vnd | decimal(15,0) | NO | — | — | — |
| policy_id | bigint unsigned | NO | — | MUL | — |
| expires_at | datetime(6) | NO | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### payment_intents

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| claim_id | bigint unsigned | NO | — | MUL | — |
| source | varchar(20) | NO | — | — | — |
| reference_code | char(27) | NO | — | UNI | — |
| request_key | varchar(100) | NO | — | — | — |
| requested_vnd | decimal(15,0) | NO | — | — | — |
| intent_mode | varchar(12) | NO | — | — | — |
| expires_at | datetime(6) | NO | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### payment_receipts

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| source | varchar(20) | NO | — | MUL | — |
| provider | varchar(20) | NO | — | — | — |
| provider_tx_id | varchar(90) | NO | — | — | — |
| intent_id | bigint unsigned | YES | — | MUL | — |
| book_id | bigint unsigned | YES | — | MUL | — |
| event_hash | char(64) | NO | — | — | — |
| ingest_key | char(36) | NO | — | — | — |
| bank_reference | varchar(120) | YES | — | — | — |
| payment_code | varchar(27) | YES | — | — | — |
| received_vnd | decimal(15,0) | NO | — | — | — |
| applied_vnd | decimal(15,0) | NO | 0 | — | — |
| disposition | varchar(28) | NO | — | — | — |
| provider_at | datetime(6) | NO | — | — | — |
| recorded_by | bigint unsigned | YES | — | MUL | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### places

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| code | varchar(40) | NO | — | — | — |
| supply_status | varchar(32) | NO | AVAILABLE | — | — |
| visibility | varchar(16) | NO | VISIBLE | — | — |
| published_revision_id | bigint unsigned | YES | — | MUL | — |
| archived_at | datetime(6) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### product_inquiries

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| product_id | bigint unsigned | NO | — | MUL | — |
| customer_user_id | bigint unsigned | NO | — | MUL | — |
| message | varchar(2000) | NO | — | — | — |
| contact_snapshot | varchar(500) | NO | — | — | — |
| status | varchar(32) | NO | OPEN | — | — |
| reply | varchar(2000) | YES | — | — | — |
| replied_by | bigint unsigned | YES | — | MUL | — |
| replied_at | datetime(6) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### reservation_sets

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| booking_id | bigint unsigned | YES | — | MUL | — |
| proposal_id | bigint unsigned | YES | — | UNI | — |
| status | varchar(32) | NO | — | MUL | — |
| hold_started_at | datetime(6) | YES | — | — | — |
| expires_at | datetime(6) | YES | — | — | — |
| released_at | datetime(6) | YES | — | — | — |
| release_reason | varchar(1000) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| version | int unsigned | NO | 1 | — | — |
| purpose | varchar(16) | NO | INITIAL | — | — |
| base_set_id | bigint unsigned | YES | — | MUL | — |
| total_vnd | decimal(15,0) | YES | — | — | — |
| terms_snapshot | json | YES | — | — | — |
| first_starts_at | datetime(6) | YES | — | — | — |
| last_ends_at | datetime(6) | YES | — | — | — |
| accepted_at | datetime(6) | YES | — | — | — |
| acceptance_evidence | json | YES | — | — | — |
| committed_booking_id | bigint unsigned | YES | — | UNI STORED GENERATED | (case when (`status` = _utf8mb4\'COMMITTED\') then `booking_id` else NULL end) |
| change_booking_id | bigint unsigned | YES | — | — STORED GENERATED | (case when (`purpose` = _utf8mb4\'RESCHEDULE\') then `booking_id` else NULL end) |
| initial_proposal_id | bigint unsigned | YES | — | — STORED GENERATED | (case when (`purpose` = _utf8mb4\'INITIAL\') then `proposal_id` else NULL end) |

### resource_handovers

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| usage_id | bigint unsigned | NO | — | MUL | — |
| event_kind | varchar(16) | NO | — | — | — |
| quantity | int unsigned | NO | — | — | — |
| returns_event_id | bigint unsigned | YES | — | MUL | — |
| origin_kind | varchar(16) | YES | — | — STORED GENERATED | (case when (`returns_event_id` is not null) then _utf8mb4\'ISSUE\' else NULL end) |
| condition_note | varchar(1000) | NO | — | — | — |
| occurred_at | datetime(6) | NO | — | — | — |
| recorded_by | bigint unsigned | NO | — | MUL | — |
| incident_id | bigint unsigned | YES | — | MUL | — |
| operation_key | varchar(100) | NO | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| incident_kind | varchar(16) | YES | — | — STORED GENERATED | (case when (`incident_id` is not null) then _utf8mb4\'INCIDENT\' else NULL end) |

### resources

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| code | varchar(40) | NO | — | — | — |
| name | varchar(150) | NO | — | — | — |
| resource_type | varchar(32) | NO | — | — | — |
| total_quantity | int unsigned | NO | — | — | — |
| max_people_per_unit | int unsigned | YES | — | — | — |
| archived_at | datetime(6) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| supply_contact | varchar(1000) | YES | — | — | — |

### reviews

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | — | — |
| booking_id | bigint unsigned | NO | — | UNI | — |
| customer_user_id | bigint unsigned | NO | — | — | — |
| rating | int unsigned | NO | — | — | — |
| comment | varchar(4000) | NO | — | — | — |
| hidden_by | bigint unsigned | YES | — | MUL | — |
| hidden_at | datetime(6) | YES | — | — | — |
| hidden_reason | varchar(2000) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| moderation_status | varchar(16) | NO | PENDING | MUL | — |
| moderation_reason | varchar(2000) | YES | — | — | — |
| moderated_by | bigint unsigned | YES | — | MUL | — |
| moderated_at | datetime(6) | YES | — | — | — |
| moderation_version | int unsigned | NO | 1 | — | — |
| reply_text | varchar(4000) | YES | — | — | — |
| replied_by | bigint unsigned | YES | — | MUL | — |
| replied_at | datetime(6) | YES | — | — | — |
| reply_status | varchar(16) | YES | — | MUL | — |
| reply_moderation_reason | varchar(2000) | YES | — | — | — |
| reply_moderated_by | bigint unsigned | YES | — | MUL | — |
| reply_moderated_at | datetime(6) | YES | — | — | — |

### revision_media

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| revision_id | bigint unsigned | NO | — | MUL | — |
| storage_provider | varchar(32) | NO | — | — | — |
| object_key | varchar(500) | NO | — | — | — |
| mime_type | varchar(100) | NO | — | — | — |
| size_bytes | bigint unsigned | NO | — | — | — |
| uploaded_by | bigint unsigned | NO | — | MUL | — |
| sort_order | int unsigned | NO | — | — | — |
| is_cover | tinyint unsigned | NO | 0 | — | — |
| caption | varchar(500) | YES | — | — | — |
| cover_revision_id | bigint unsigned | YES | — | UNI STORED GENERATED | (case when (`is_cover` = 1) then `revision_id` else NULL end) |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### rooms

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| code | varchar(40) | NO | — | — | — |
| max_guests | int unsigned | NO | — | — | — |
| nightly_price_vnd | decimal(15,0) | NO | — | — | — |
| check_in_time | time | NO | 14:00:00 | — | — |
| check_out_time | time | NO | 12:00:00 | — | — |
| supply_status | varchar(32) | NO | AVAILABLE | — | — |
| visibility | varchar(32) | NO | VISIBLE | — | — |
| published_revision_id | bigint unsigned | YES | — | MUL | — |
| archived_at | datetime(6) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| place_id | bigint unsigned | YES | — | MUL | — |
| terms | json | YES | — | — | — |

### schedule_requests

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| customer_user_id | bigint unsigned | YES | — | MUL | — |
| request_code | varchar(40) | NO | — | UNI | — |
| message | varchar(4000) | NO | — | — | — |
| preferences | json | NO | — | — | — |
| status | varchar(32) | NO | OPEN | — | — |
| first_hold_started_at | datetime(6) | YES | — | — | — |
| initial_hold_deadline | datetime(6) | YES | — | — | — |
| closed_reason | varchar(2000) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| request_kind | varchar(32) | NO | PRIVATE_SCHEDULE | — | — |
| booking_id | bigint unsigned | YES | — | MUL | — |
| service_id | bigint unsigned | YES | — | MUL | — |
| created_by | bigint unsigned | YES | — | MUL | — |
| contact_snapshot | json | YES | — | — | — |
| reply | varchar(4000) | YES | — | — | — |
| replied_by | bigint unsigned | YES | — | MUL | — |
| replied_at | datetime(6) | YES | — | — | — |
| active_change_booking_id | bigint unsigned | YES | — | UNI STORED GENERATED | (case when ((`request_kind` = _utf8mb4\'BOOKING_CHANGE\') and (`status` in (_utf8mb4\'OPEN\',_utf8mb4\'PROPOSED\'))) then `booking_id` else NULL end) |
| base_reservation_set_id | bigint unsigned | YES | — | MUL | — |
| closed_at | datetime(6) | YES | — | — | — |
| closed_by | bigint unsigned | YES | — | MUL | — |
| resolution_code | varchar(40) | YES | — | — | — |
| active_cancel_booking_id | bigint unsigned | YES | — | UNI STORED GENERATED | (case when ((`request_kind` = _utf8mb4\'BOOKING_CANCEL\') and (`status` = _utf8mb4\'OPEN\')) then `booking_id` else NULL end) |

### service_offers

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | — | — |
| service_id | bigint unsigned | NO | — | MUL | — |
| name | varchar(150) | NO | — | — | — |
| participation_mode | varchar(32) | NO | — | — | — |
| pricing_type | varchar(32) | NO | — | — | — |
| unit_price_vnd | decimal(15,0) | NO | — | — | — |
| unit_label | varchar(60) | NO | — | — | — |
| min_participants | int unsigned | NO | — | — | — |
| max_participants | int unsigned | NO | — | — | — |
| max_units | int unsigned | YES | — | — | — |
| participants_per_unit | int unsigned | YES | — | — | — |
| terms | json | NO | — | — | — |
| addons | json | NO | json_object(_utf8mb4\'schema_version\',1,_utf8mb4\'items\',json_array()) | — DEFAULT_GENERATED | — |
| is_active | tinyint unsigned | NO | 1 | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### service_slots

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| service_id | bigint unsigned | NO | — | MUL | — |
| starts_at | datetime(6) | NO | — | — | — |
| ends_at | datetime(6) | NO | — | — | — |
| person_capacity | int unsigned | NO | — | — | — |
| visibility | varchar(32) | NO | PUBLIC | — | — |
| sales_status | varchar(32) | NO | DRAFT | — | — |
| created_by | bigint unsigned | NO | — | MUL | — |
| archived_at | datetime(6) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| place_id | bigint unsigned | YES | — | MUL | — |
| readiness_status | varchar(32) | NO | AWAITING_CONFIRMATION | — | — |
| readiness_note | varchar(1000) | YES | — | — | — |
| readiness_confirmed_by | bigint unsigned | YES | — | MUL | — |
| readiness_confirmed_at | datetime(6) | YES | — | — | — |

### services

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | MUL | — |
| code | varchar(40) | NO | — | — | — |
| category_id | bigint unsigned | NO | — | MUL | — |
| category_kind | varchar(16) | NO | SERVICE | — | — |
| default_duration_minutes | int unsigned | NO | — | — | — |
| supply_status | varchar(32) | NO | AVAILABLE | — | — |
| visibility | varchar(32) | NO | VISIBLE | — | — |
| published_revision_id | bigint unsigned | YES | — | MUL | — |
| archived_at | datetime(6) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| default_place_id | bigint unsigned | YES | — | MUL | — |

### slot_offer_resource_rules

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | — | — |
| slot_id | bigint unsigned | NO | — | — | — |
| slot_offer_id | bigint unsigned | NO | — | MUL | — |
| assignment_id | bigint unsigned | NO | — | MUL | — |
| usage_basis | varchar(32) | NO | — | — | — |
| units_required | int unsigned | NO | — | — | — |
| max_people_per_unit | int unsigned | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### slot_offers

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | — | — |
| service_id | bigint unsigned | NO | — | — | — |
| slot_id | bigint unsigned | NO | — | MUL | — |
| offer_id | bigint unsigned | NO | — | MUL | — |
| is_enabled | tinyint unsigned | NO | 1 | — | — |
| price_override_vnd | decimal(15,0) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |

### slot_resource_assignments

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| household_id | bigint unsigned | NO | — | — | — |
| slot_id | bigint unsigned | NO | — | MUL | — |
| resource_id | bigint unsigned | NO | — | MUL | — |
| quantity | int unsigned | NO | — | — | — |
| allocation_mode | varchar(32) | NO | — | — | — |
| note | varchar(1000) | YES | — | — | — |
| released_at | datetime(6) | YES | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
| preparation_minutes | int unsigned | NO | 0 | — | — |
| cleanup_minutes | int unsigned | NO | 0 | — | — |

### user_notification_preferences

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| user_id | bigint unsigned | NO | — | PRI | — |
| chat_badge | tinyint unsigned | NO | 1 | — | — |
| notification_badge | tinyint unsigned | NO | 1 | — | — |

### users

| Cột | Kiểu | NULL | Mặc định | Khóa/Extra | Biểu thức |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | NO | — | PRI auto_increment | — |
| email | varchar(254) | NO | — | UNI | — |
| phone | varchar(32) | YES | — | — | — |
| display_name | varchar(150) | NO | — | — | — |
| password_hash | varchar(255) | NO | — | — | — |
| role | varchar(32) | NO | CUSTOMER | — | — |
| status | varchar(32) | NO | ACTIVE | — | — |
| disabled_at | datetime(6) | YES | — | — | — |
| updated_at | datetime(6) | NO | — | — | — |
| created_at | datetime(6) | NO | CURRENT_TIMESTAMP(6) | — DEFAULT_GENERATED | — |
