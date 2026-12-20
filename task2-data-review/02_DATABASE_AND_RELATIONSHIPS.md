# Bảng và quan hệ dữ liệu

Có 72 bảng nghiệp vụ trong schema MySQL cô lập. Migration 002 tạo nền compact, 003–016 bổ sung mô hình khảo sát, vận hành và tài chính. 001 là schema legacy dành cho hồi quy và chuyển đổi.

- [ERD du lịch cộng đồng](evidence/ERD_COMMUNITY_DATA.md)
- [MySQL JSON chứa cột, PK, UNIQUE, FK và CHECK](evidence/mysql-schema.json)
- [OpenAPI sinh từ commit đã chốt](evidence/openapi.json), 281 đường dẫn. Router và schema Zod xác định quyền và validation thực tế cho từng lệnh.

## Khóa ngoại thực đo

| Nguồn | Constraint | Cột | Bảng đích | Cột đích | On delete |
| --- | --- | --- | --- | --- | --- |
| activity_events | fk_v3_event_actor | actor_user_id | users | id | NO ACTION |
| activity_events | fk_v3_event_booking | booking_id + household_id | bookings | id + household_id | NO ACTION |
| activity_events | fk_v3_event_cause | caused_by_event_id | activity_events | id | NO ACTION |
| activity_events | fk_v3_event_household | household_id | households | id | NO ACTION |
| auth_sessions | fk_auth_sessions_user_id | user_id | users | id | NO ACTION |
| availability_blocks | fk_v3_block_actor | created_by | users | id | NO ACTION |
| availability_blocks | fk_v3_block_resource | resource_id + household_id | resources | id + household_id | NO ACTION |
| availability_blocks | fk_v3_block_room | room_id + household_id | rooms | id + household_id | NO ACTION |
| booking_adjustments | fk_adjustment_actor | accepted_by | users | id | NO ACTION |
| booking_adjustments | fk_adjustment_booking | booking_id | bookings | id | NO ACTION |
| booking_adjustments | fk_adjustment_claim | claim_id | payment_claims | id | NO ACTION |
| booking_adjustments | fk_adjustment_new_set | new_set_id | reservation_sets | id | NO ACTION |
| booking_adjustments | fk_adjustment_old_set | old_set_id | reservation_sets | id | NO ACTION |
| booking_adjustments | fk_adjustment_proposal | proposal_id | booking_proposals | id | NO ACTION |
| booking_demo_payment_transactions | fk_demo_payment_actor | recorded_by | users | id | NO ACTION |
| booking_demo_payment_transactions | fk_demo_payment_intent | intent_id | booking_payment_intents | id | NO ACTION |
| booking_disputes | fk_booking_dispute_book | book_id | finance_books | id | NO ACTION |
| booking_disputes | fk_booking_dispute_booking | booking_id | bookings | id | NO ACTION |
| booking_disputes | fk_booking_dispute_complaint | complaint_id | complaints | id | NO ACTION |
| booking_disputes | fk_booking_dispute_item | item_id | booking_items | id | NO ACTION |
| booking_disputes | fk_booking_dispute_response_actor | response_by | users | id | NO ACTION |
| booking_fulfillment | fk_fulfillment_booking | booking_id | bookings | id | NO ACTION |
| booking_fulfillment | fk_fulfillment_checkin_actor | checked_in_by | users | id | NO ACTION |
| booking_fulfillment | fk_fulfillment_set | reservation_set_id | reservation_sets | id | NO ACTION |
| booking_items | fk_items_source | source_item_id + household_id | booking_items | id + household_id | NO ACTION |
| booking_items | fk_v3_item_offer | offer_id + service_id + household_id | service_offers | id + service_id + household_id | NO ACTION |
| booking_items | fk_v3_item_outcome_actor | outcome_recorded_by | users | id | NO ACTION |
| booking_items | fk_v3_item_room | room_id + household_id | rooms | id + household_id | NO ACTION |
| booking_items | fk_v3_item_set | reservation_set_id + household_id | reservation_sets | id + household_id | NO ACTION |
| booking_items | fk_v3_item_slot_offer | slot_id + offer_id + service_id + household_id | slot_offers | slot_id + offer_id + service_id + household_id | NO ACTION |
| booking_obligation_decisions | fk_booking_obligation_actor | actor_id | users | id | NO ACTION |
| booking_obligation_decisions | fk_booking_obligation_book | book_id | finance_books | id | NO ACTION |
| booking_obligation_decisions | fk_booking_obligation_booking | booking_id | bookings | id | NO ACTION |
| booking_payment_intents | fk_booking_payment_booking | booking_id | bookings | id | NO ACTION |
| booking_proposals | fk_booking_proposals_created_by | created_by | users | id | NO ACTION |
| booking_proposals | fk_booking_proposals_request_id_household_id | request_id + household_id | schedule_requests | id + household_id | NO ACTION |
| booking_proposals | fk_proposals_change_request | request_id + booking_id + household_id | schedule_requests | id + booking_id + household_id | NO ACTION |
| bookings | fk_bookings_accepted_proposal_id_schedule_request_b9753cabaa | accepted_proposal_id + schedule_request_id + household_id | booking_proposals | id + request_id + household_id | NO ACTION |
| bookings | fk_bookings_created_by | created_by | users | id | NO ACTION |
| bookings | fk_bookings_current_set | current_reservation_set_id + id + household_id | reservation_sets | id + booking_id + household_id | NO ACTION |
| bookings | fk_bookings_customer_user_id | customer_user_id | users | id | NO ACTION |
| bookings | fk_bookings_household_id | household_id | households | id | NO ACTION |
| bookings | fk_bookings_schedule_request_id_customer_user_id__d88feff164 | schedule_request_id + customer_user_id + household_id | schedule_requests | id + customer_user_id + household_id | NO ACTION |
| chat_messages | fk_chat_message_actor | sender_user_id | users | id | NO ACTION |
| chat_messages | fk_chat_message_thread | thread_id | chat_threads | id | NO ACTION |
| chat_threads | fk_chat_customer | customer_user_id | users | id | NO ACTION |
| chat_threads | fk_chat_household | household_id | households | id | NO ACTION |
| complaints | fk_complaints_booking_id_household_id | booking_id + household_id | bookings | id + household_id | NO ACTION |
| complaints | fk_complaints_handled_by | handled_by | users | id | NO ACTION |
| complaints | fk_complaints_household_id | household_id | households | id | NO ACTION |
| complaints | fk_complaints_reported_by | reported_by | users | id | NO ACTION |
| complaints | fk_incident_item | item_id + household_id | booking_items | id + household_id | NO ACTION |
| content_revisions | fk_content_revisions_article_id | article_id | cultural_articles | id | NO ACTION |
| content_revisions | fk_content_revisions_household_profile_id | household_profile_id | households | id | NO ACTION |
| content_revisions | fk_content_revisions_product_id | product_id | local_products | id | NO ACTION |
| content_revisions | fk_content_revisions_reviewed_by | reviewed_by | users | id | NO ACTION |
| content_revisions | fk_content_revisions_room_id | room_id | rooms | id | NO ACTION |
| content_revisions | fk_content_revisions_service_id | service_id | services | id | NO ACTION |
| content_revisions | fk_content_revisions_submitted_by | submitted_by | users | id | NO ACTION |
| content_revisions | fk_revisions_place | place_id | places | id | NO ACTION |
| cooperation_agreements | fk_cooperation_agreement_actor | accepted_by | users | id | NO ACTION |
| cooperation_agreements | fk_cooperation_agreement_household | household_id | households | id | NO ACTION |
| cooperation_agreements | fk_cooperation_agreement_policy | policy_id | finance_policy_versions | id | NO ACTION |
| cooperation_agreements | fk_cooperation_agreement_terms | terms_id | cooperation_terms | id | NO ACTION |
| cooperation_fee_months | fk_cooperation_month_claim | claim_id | cooperation_invoices | claim_id | NO ACTION |
| cooperation_fee_months | fk_cooperation_month_household | household_id | households | id | NO ACTION |
| cooperation_invoices | fk_cooperation_invoice_agreement | agreement_id | cooperation_agreements | id | NO ACTION |
| cooperation_invoices | fk_cooperation_invoice_claim | claim_id | payment_claims | id | NO ACTION |
| cooperation_invoices | fk_cooperation_invoice_household | household_id | households | id | NO ACTION |
| cooperation_profiles | fk_cooperation_payout_admin | payout_verified_by | users | id | NO ACTION |
| cooperation_profiles | fk_cooperation_profile_household | household_id | households | id | NO ACTION |
| cooperation_terms | fk_cooperation_terms_admin | created_by | users | id | NO ACTION |
| cultural_articles | fk_articles_category | category_id + category_kind | categories | id + kind | NO ACTION |
| cultural_articles | fk_cultural_articles_author_user_id | author_user_id | users | id | NO ACTION |
| cultural_articles | fk_cultural_articles_household_id | household_id | households | id | NO ACTION |
| cultural_articles | fk_cultural_articles_published_revision_id_id | published_revision_id + id | content_revisions | id + article_id | NO ACTION |
| deposit_credit_movements | fk_movements_actor | recorded_by | users | id | NO ACTION |
| deposit_credit_movements | fk_movements_booking | booking_id + household_id | bookings | id + household_id | NO ACTION |
| deposit_credit_movements | fk_movements_credit | credit_id + household_id | deposit_credits | id + household_id | NO ACTION |
| deposit_credit_movements | fk_movements_origin | restores_movement_id + credit_id + booking_id + household_id + origin_kind | deposit_credit_movements | id + credit_id + booking_id + household_id + movement_kind | NO ACTION |
| deposit_credits | fk_credits_actor | recorded_by | users | id | NO ACTION |
| deposit_credits | fk_credits_customer | source_booking_id + customer_user_id + household_id | bookings | id + customer_user_id + household_id | NO ACTION |
| deposit_credits | fk_credits_source | source_receipt_id + source_booking_id + household_id + source_type + source_purpose | financial_entries | id + booking_id + household_id + entry_type + receipt_purpose | NO ACTION |
| finance_books | fk_finance_book_booking | booking_id | bookings | id | NO ACTION |
| finance_books | fk_finance_book_household | household_id | households | id | NO ACTION |
| finance_books | fk_finance_book_policy | policy_id + source | finance_policy_versions | id + source | NO ACTION |
| finance_debt_claims | fk_debt_booking | booking_id | bookings | id | NO ACTION |
| finance_debt_claims | fk_debt_claim | claim_id | payment_claims | id | NO ACTION |
| finance_debt_movements | fk_debt_movement_actor | actor_id | users | id | NO ACTION |
| finance_debt_movements | fk_debt_movement_book | book_id | finance_books | id | NO ACTION |
| finance_debt_offset_consents | fk_debt_consent_actor | actor_id | users | id | NO ACTION |
| finance_debt_offset_consents | fk_debt_consent_booking | booking_id | bookings | id | NO ACTION |
| finance_debt_offset_consents | fk_debt_consent_earning | earning_booking_id | bookings | id | NO ACTION |
| finance_journal | fk_finance_journal_actor | actor_user_id | users | id | NO ACTION |
| finance_journal | fk_finance_journal_book | book_id | finance_books | id | NO ACTION |
| finance_mock_outbound_transfers | fk_mock_outbound_actor | recorded_by | users | id | NO ACTION |
| finance_mock_outbound_transfers | fk_mock_outbound_order | order_id | finance_outbound_orders | id | NO ACTION |
| finance_outbound_events | fk_outbound_event_actor | actor_id | users | id | NO ACTION |
| finance_outbound_events | fk_outbound_event_order | order_id | finance_outbound_orders | id | NO ACTION |
| finance_outbound_lines | fk_outbound_line_booking | booking_id | bookings | id | NO ACTION |
| finance_outbound_lines | fk_outbound_line_order | order_id | finance_outbound_orders | id | NO ACTION |
| finance_outbound_lines | fk_outbound_line_reservation | book_id + reservation_id | finance_reservations | book_id + id | NO ACTION |
| finance_outbound_lines | fk_outbound_line_settlement | book_id + settlement_id | finance_settlements | book_id + id | NO ACTION |
| finance_outbound_orders | fk_outbound_claimant | claimed_by | users | id | NO ACTION |
| finance_outbound_orders | fk_outbound_creator | created_by | users | id | NO ACTION |
| finance_outbound_orders | fk_outbound_household | household_id | households | id | NO ACTION |
| finance_platform_expense_events | fk_platform_expense_event_actor | actor_id | users | id | NO ACTION |
| finance_platform_expense_events | fk_platform_expense_event_parent | expense_id | finance_platform_expenses | id | NO ACTION |
| finance_platform_expenses | fk_platform_expense_actor | actor_id | users | id | NO ACTION |
| finance_policy_versions | fk_finance_policy_actor | created_by | users | id | NO ACTION |
| finance_refund_recipients | fk_refund_recipient_booking | booking_id | bookings | id | NO ACTION |
| finance_refund_recipients | fk_refund_recipient_user | user_id | users | id | NO ACTION |
| finance_refund_recipients | fk_refund_recipient_verifier | verified_by | users | id | NO ACTION |
| finance_reservations | fk_finance_reservation_actor | created_by | users | id | NO ACTION |
| finance_reservations | fk_finance_reservation_book | book_id | finance_books | id | NO ACTION |
| finance_reservations | fk_finance_reservation_release_actor | released_by | users | id | NO ACTION |
| finance_settlements | fk_settlement_actor | created_by | users | id | NO ACTION |
| finance_settlements | fk_settlement_book | book_id | finance_books | id | NO ACTION |
| finance_settlements | fk_settlement_booking | booking_id | bookings | id | NO ACTION |
| finance_settlements | fk_settlement_set | reservation_set_id | reservation_sets | id | NO ACTION |
| finance_voucher_uses | fk_finance_voucher_use_booking | booking_id | bookings | id | NO ACTION |
| finance_voucher_uses | fk_finance_voucher_use_program | voucher_id | finance_vouchers | id | NO ACTION |
| finance_vouchers | fk_finance_voucher_creator | created_by | users | id | NO ACTION |
| finance_vouchers | fk_finance_voucher_household | household_id | households | id | NO ACTION |
| financial_entries | fk_finance_any_agreement | agreement_id + household_id + agreement_type | financial_entries | id + household_id + entry_type | NO ACTION |
| financial_entries | fk_finance_credit | deposit_credit_id + household_id | deposit_credits | id + household_id | NO ACTION |
| financial_entries | fk_finance_credit_agreement | agreement_id + deposit_credit_id + household_id + agreement_type | financial_entries | id + deposit_credit_id + household_id + entry_type | NO ACTION |
| financial_entries | fk_finance_reversal_amount | reverses_entry_id + household_id + entry_type + amount_vnd | financial_entries | id + household_id + entry_type + amount_vnd | NO ACTION |
| financial_entries | fk_finance_reversal_booking | reverses_entry_id + booking_id + household_id + entry_type | financial_entries | id + booking_id + household_id + entry_type | NO ACTION |
| financial_entries | fk_finance_reversal_credit | reverses_entry_id + deposit_credit_id + household_id + entry_type | financial_entries | id + deposit_credit_id + household_id + entry_type | NO ACTION |
| financial_entries | fk_v3_finance_actor | recorded_by | users | id | NO ACTION |
| financial_entries | fk_v3_finance_agreement | agreement_id + booking_id + household_id + agreement_type | financial_entries | id + booking_id + household_id + entry_type | NO ACTION |
| financial_entries | fk_v3_finance_booking | booking_id + household_id | bookings | id + household_id | NO ACTION |
| financial_entries | fk_v3_finance_household | household_id | households | id | NO ACTION |
| financial_entries | fk_v3_finance_reversal | reverses_entry_id + household_id + entry_type | financial_entries | id + household_id + entry_type | NO ACTION |
| fulfillment_events | fk_fulfillment_event_actor | actor_id | users | id | NO ACTION |
| fulfillment_events | fk_fulfillment_event_booking | booking_id | bookings | id | NO ACTION |
| fulfillment_events | fk_fulfillment_event_item | item_id | booking_items | id | NO ACTION |
| fulfillment_policies | fk_fulfillment_policy_admin | created_by | users | id | NO ACTION |
| household_expenses | fk_expense_actor | recorded_by | users | id | NO ACTION |
| household_expenses | fk_expense_household | household_id | households | id | NO ACTION |
| households | fk_households_owner_user_id | owner_user_id | users | id | NO ACTION |
| households | fk_households_published_revision_id_id | published_revision_id + id | content_revisions | id + household_profile_id | NO ACTION |
| idempotency_keys | fk_idempotency_keys_actor_user_id | actor_user_id | users | id | NO ACTION |
| item_resource_usages | fk_v3_usage_assignment | assignment_id + slot_id + household_id | slot_resource_assignments | id + slot_id + household_id | NO ACTION |
| item_resource_usages | fk_v3_usage_item | item_id + slot_id + household_id | booking_items | id + slot_id + household_id | NO ACTION |
| local_products | fk_local_products_household_id | household_id | households | id | NO ACTION |
| local_products | fk_local_products_published_revision_id_id | published_revision_id + id | content_revisions | id + product_id | NO ACTION |
| local_products | fk_v3_product_category | category_id + category_kind | categories | id + kind | NO ACTION |
| notifications | fk_notifications_user_id | user_id | users | id | NO ACTION |
| payment_claims | fk_claim_booking | booking_id | bookings | id | NO ACTION |
| payment_claims | fk_claim_household | household_id | households | id | NO ACTION |
| payment_claims | fk_claim_policy | policy_id + source | finance_policy_versions | id + source | NO ACTION |
| payment_intents | fk_new_payment_claim | claim_id + source | payment_claims | id + source | NO ACTION |
| payment_receipts | fk_receipt_actor | recorded_by | users | id | NO ACTION |
| payment_receipts | fk_receipt_book | book_id | finance_books | id | NO ACTION |
| payment_receipts | fk_receipt_intent | intent_id + source | payment_intents | id + source | NO ACTION |
| places | fk_places_household | household_id | households | id | NO ACTION |
| places | fk_places_published | published_revision_id + id | content_revisions | id + place_id | NO ACTION |
| product_inquiries | fk_product_inquiries_customer_user_id | customer_user_id | users | id | NO ACTION |
| product_inquiries | fk_product_inquiries_product_id_household_id | product_id + household_id | local_products | id + household_id | NO ACTION |
| product_inquiries | fk_product_inquiries_replied_by | replied_by | users | id | NO ACTION |
| reservation_sets | fk_reservation_sets_booking_id_household_id | booking_id + household_id | bookings | id + household_id | NO ACTION |
| reservation_sets | fk_reservation_sets_household_id | household_id | households | id | NO ACTION |
| reservation_sets | fk_reservation_sets_proposal_id_household_id | proposal_id + household_id | booking_proposals | id + household_id | NO ACTION |
| reservation_sets | fk_sets_base | base_set_id + booking_id + household_id | reservation_sets | id + booking_id + household_id | NO ACTION |
| reservation_sets | fk_sets_change_proposal | proposal_id + change_booking_id + household_id | booking_proposals | id + booking_id + household_id | NO ACTION |
| reservation_sets | fk_sets_initial_proposal | booking_id + initial_proposal_id + household_id | bookings | id + accepted_proposal_id + household_id | NO ACTION |
| resource_handovers | fk_handovers_actor | recorded_by | users | id | NO ACTION |
| resource_handovers | fk_handovers_incident | incident_id + household_id + incident_kind | complaints | id + household_id + feedback_kind | NO ACTION |
| resource_handovers | fk_handovers_origin | returns_event_id + usage_id + household_id + origin_kind | resource_handovers | id + usage_id + household_id + event_kind | NO ACTION |
| resource_handovers | fk_handovers_usage | usage_id + household_id | item_resource_usages | id + household_id | NO ACTION |
| resources | fk_resources_household_id | household_id | households | id | NO ACTION |
| reviews | fk_reviews_booking_id_customer_user_id_household_id | booking_id + customer_user_id + household_id | bookings | id + customer_user_id + household_id | NO ACTION |
| reviews | fk_reviews_hidden_by | hidden_by | users | id | NO ACTION |
| reviews | fk_reviews_moderator | moderated_by | users | id | NO ACTION |
| reviews | fk_reviews_reply_author | replied_by | users | id | NO ACTION |
| reviews | fk_reviews_reply_moderator | reply_moderated_by | users | id | NO ACTION |
| revision_media | fk_v3_media_revision | revision_id | content_revisions | id | NO ACTION |
| revision_media | fk_v3_media_uploader | uploaded_by | users | id | NO ACTION |
| rooms | fk_rooms_household_id | household_id | households | id | NO ACTION |
| rooms | fk_rooms_place | place_id + household_id | places | id + household_id | NO ACTION |
| rooms | fk_rooms_published_revision_id_id | published_revision_id + id | content_revisions | id + room_id | NO ACTION |
| schedule_requests | fk_requests_actor | created_by | users | id | NO ACTION |
| schedule_requests | fk_requests_base_set | base_reservation_set_id + booking_id + household_id | reservation_sets | id + booking_id + household_id | NO ACTION |
| schedule_requests | fk_requests_booking | booking_id + household_id | bookings | id + household_id | NO ACTION |
| schedule_requests | fk_requests_booking_customer | booking_id + customer_user_id + household_id | bookings | id + customer_user_id + household_id | NO ACTION |
| schedule_requests | fk_requests_closed_by | closed_by | users | id | NO ACTION |
| schedule_requests | fk_requests_reply_actor | replied_by | users | id | NO ACTION |
| schedule_requests | fk_requests_service | service_id + household_id | services | id + household_id | NO ACTION |
| schedule_requests | fk_schedule_requests_customer_user_id | customer_user_id | users | id | NO ACTION |
| schedule_requests | fk_schedule_requests_household_id | household_id | households | id | NO ACTION |
| service_offers | fk_service_offers_service_id_household_id | service_id + household_id | services | id + household_id | NO ACTION |
| service_slots | fk_service_slots_created_by | created_by | users | id | NO ACTION |
| service_slots | fk_service_slots_service_id_household_id | service_id + household_id | services | id + household_id | NO ACTION |
| service_slots | fk_slots_confirmation_actor | readiness_confirmed_by | users | id | NO ACTION |
| service_slots | fk_slots_place | place_id + household_id | places | id + household_id | NO ACTION |
| services | fk_services_household_id | household_id | households | id | NO ACTION |
| services | fk_services_place | default_place_id + household_id | places | id + household_id | NO ACTION |
| services | fk_services_published_revision_id_id | published_revision_id + id | content_revisions | id + service_id | NO ACTION |
| services | fk_v3_service_category | category_id + category_kind | categories | id + kind | NO ACTION |
| slot_offer_resource_rules | fk_slot_offer_resource_rules_assignment_id_slot_i_e4ee4571d9 | assignment_id + slot_id + household_id | slot_resource_assignments | id + slot_id + household_id | NO ACTION |
| slot_offer_resource_rules | fk_slot_offer_resource_rules_slot_offer_id_slot_i_e5885221e6 | slot_offer_id + slot_id + household_id | slot_offers | id + slot_id + household_id | NO ACTION |
| slot_offers | fk_slot_offers_offer_id_service_id_household_id | offer_id + service_id + household_id | service_offers | id + service_id + household_id | NO ACTION |
| slot_offers | fk_slot_offers_slot_id_service_id_household_id | slot_id + service_id + household_id | service_slots | id + service_id + household_id | NO ACTION |
| slot_resource_assignments | fk_slot_resource_assignments_resource_id_household_id | resource_id + household_id | resources | id + household_id | NO ACTION |
| slot_resource_assignments | fk_slot_resource_assignments_slot_id_household_id | slot_id + household_id | service_slots | id + household_id | NO ACTION |
| user_notification_preferences | fk_notification_preferences_user | user_id | users | id | NO ACTION |

## Ràng buộc CHECK

| Bảng | Constraint | Biểu thức |
| --- | --- | --- |
| activity_events | ck_events_actor | (`actor_type` in (_utf8mb4\'CUSTOMER\',_utf8mb4\'HOUSEHOLD\',_utf8mb4\'ADMIN\',_utf8mb4\'SYSTEM\')) |
| activity_events | ck_events_approval | ((`event_type` <> _utf8mb4\'HOUSEHOLD_APPROVAL\') or ((`household_id` is not null) and (`booking_id` is null) and (`actor_type` in (_utf8mb4\'ADMIN\',_utf8mb4\'SYSTEM\')) and (`to_status` is not null) and (`to_status` in (_utf8mb4\'DRAFT\',_utf8mb4\'PENDING\',_utf8mb4\'APPROVED\',_utf8mb4\'REJECTED\',_utf8mb4\'REVOKED\')) and (`reason` is not null) and (char_length(trim(`reason`)) > 0))) |
| activity_events | ck_events_booking | ((`booking_id` is null) or (`household_id` is not null)) |
| activity_events | ck_events_booking_status | ((`event_type` <> _utf8mb4\'BOOKING_STATUS\') or ((`booking_id` is not null) and (`actor_type` in (_utf8mb4\'CUSTOMER\',_utf8mb4\'HOUSEHOLD\',_utf8mb4\'SYSTEM\')) and (`to_status` is not null) and (`to_status` in (_utf8mb4\'PENDING\',_utf8mb4\'CONFIRMED\',_utf8mb4\'REJECTED\',_utf8mb4\'EXPIRED\',_utf8mb4\'CANCELLED\',_utf8mb4\'COMPLETED\',_utf8mb4\'NO_SHOW\',_utf8mb4\'INTERRUPTED\')))) |
| activity_events | ck_events_type | (`event_type` in (_utf8mb4\'HOUSEHOLD_APPROVAL\',_utf8mb4\'BOOKING_STATUS\',_utf8mb4\'CONTENT_REVIEW\',_utf8mb4\'ITEM_OUTCOME\',_utf8mb4\'FINANCIAL_ENTRY\',_utf8mb4\'OTHER\')) |
| activity_events | ck_events_user | ((`actor_type` = _utf8mb4\'SYSTEM\') or (`actor_user_id` is not null)) |
| availability_blocks | ck_blocks_interval | (`ends_at` > `starts_at`) |
| availability_blocks | ck_blocks_quantity | ((`quantity` > 0) and ((`room_id` is null) or (`quantity` = 1))) |
| availability_blocks | ck_blocks_reason | (char_length(trim(`reason`)) > 0) |
| availability_blocks | ck_blocks_target | (((`room_id` is not null) + (`resource_id` is not null)) = 1) |
| booking_adjustments | ck_booking_adjustment_state | ((`status` in (_utf8mb4\'WAITING_PAYMENT\',_utf8mb4\'APPLIED\',_utf8mb4\'ABANDONED\')) and ((`resolved_at` is null) = (`status` = _utf8mb4\'WAITING_PAYMENT\')) and (`old_set_id` <> `new_set_id`)) |
| booking_demo_payment_transactions | ck_demo_payment_amount | ((`received_vnd` > 0) and (`applied_vnd` >= 0) and (`applied_vnd` <= `received_vnd`)) |
| booking_disputes | ck_booking_dispute_funds | (json_type(`locked_funds`) = _utf8mb4\'OBJECT\') |
| booking_disputes | ck_booking_dispute_response | (((`response_text` is null) = (`response_by` is null)) and ((`response_at` is null) = (`response_by` is null))) |
| booking_disputes | ck_booking_dispute_type | (`issue_type` in (_utf8mb4\'SERVICE\',_utf8mb4\'NO_SHOW\',_utf8mb4\'CANCELLATION\',_utf8mb4\'PAYMENT\',_utf8mb4\'OTHER\')) |
| booking_fulfillment | ck_fulfillment_arrival | (((`checked_in_at` is null) = (`checked_in_by` is null)) and ((`arrival_method` is null) = (`checked_in_at` is null)) and ((`arrival_method` is null) or (`arrival_method` in (_utf8mb4\'CODE\',_utf8mb4\'ADMIN\')))) |
| booking_fulfillment | ck_fulfillment_code | (((`code_digest` is null) = (`code_expires_at` is null)) and (`attempts` <= 5)) |
| booking_fulfillment | ck_fulfillment_completion | ((`completion_method` is null) or (`completion_method` in (_utf8mb4\'BOTH\',_utf8mb4\'CUSTOMER_TIMEOUT\',_utf8mb4\'ADMIN\'))) |
| booking_fulfillment | ck_fulfillment_no_show | (((`no_show_at` is null) = (`no_show_reply_due` is null)) and ((`no_show_at` is null) or (`no_show_reply_due` > `no_show_at`))) |
| booking_fulfillment | ck_fulfillment_reminder | (`reminded_hours` in (0,24,48)) |
| booking_items | ck_items_absent | ((`reason_code` is null) or (`reason_code` <> _utf8mb4\'CUSTOMER_ABSENT\') or (`outcome` = _utf8mb4\'NOT_SERVED\')) |
| booking_items | ck_items_actual_quantity | (((`actual_served_quantity` is null) and (`actual_served_unit` is null)) or ((`actual_served_quantity` is not null) and (`actual_served_quantity` >= 0) and (`actual_served_unit` is not null) and (char_length(trim(`actual_served_unit`)) > 0))) |
| booking_items | ck_items_addons | json_schema_valid(_utf8mb4\'{"type":"array","maxItems":32,"items":{"type":"object","additionalProperties":false,"required":["key","name","quantity","unit_price_vnd","amount_vnd"],"properties":{"key":{"type":"string","pattern":"^[A-Za-z0-9_-]{1,64}$"},"name":{"type":"string","minLength":1,"maxLength":150},"quantity":{"type":"integer","minimum":1,"maximum":100000},"unit_price_vnd":{"type":"integer","minimum":0,"maximum":999999999999999},"amount_vnd":{"type":"integer","minimum":0,"maximum":999999999999999}}}}\',`addons_snapshot`) |
| booking_items | ck_items_base_amount | (((`pricing_type` = _utf8mb4\'PER_HOUR\') and (`quantity` = round((timestampdiff(MINUTE,`starts_at`,`ends_at`) / 60.0),4)) and (`base_amount_vnd` = round(((`unit_price_vnd` * timestampdiff(MINUTE,`starts_at`,`ends_at`)) / 60.0),0))) or ((`pricing_type` <> _utf8mb4\'PER_HOUR\') and (`base_amount_vnd` = round((`unit_price_vnd` * `quantity`),0)))) |
| booking_items | ck_items_detail | ((`outcome_detail` is null) or json_schema_valid(_utf8mb4\'{"type":"object","additionalProperties":false,"required":["reason","served","unserved"],"properties":{"reason":{"type":"string","minLength":1,"maxLength":2000},"served":{"type":"string","maxLength":2000},"unserved":{"type":"string","minLength":1,"maxLength":2000}}}\',`outcome_detail`)) |
| booking_items | ck_items_exclusive | (`is_exclusive` in (0,1)) |
| booking_items | ck_items_fixed_quantity | ((`pricing_type` not in (_utf8mb4\'PER_GROUP\',_utf8mb4\'PER_TRIP\',_utf8mb4\'FIXED_PACKAGE\')) or (`quantity` = 1)) |
| booking_items | ck_items_hour_minutes | ((`pricing_type` <> _utf8mb4\'PER_HOUR\') or ((second(`starts_at`) = 0) and (microsecond(`starts_at`) = 0) and (second(`ends_at`) = 0) and (microsecond(`ends_at`) = 0))) |
| booking_items | ck_items_incomplete | ((`outcome` in (_utf8mb4\'UNRESOLVED\',_utf8mb4\'SERVED\')) or ((`reason_code` is not null) and (`outcome_detail` is not null))) |
| booking_items | ck_items_interval | (`ends_at` > `starts_at`) |
| booking_items | ck_items_kind | (`kind` in (_utf8mb4\'ROOM\',_utf8mb4\'SERVICE\')) |
| booking_items | ck_items_occupancy | (((`occupied_starts_at` is null) and (`occupied_ends_at` is null)) or ((`occupied_starts_at` is not null) and (`occupied_ends_at` is not null) and (`occupied_ends_at` > `occupied_starts_at`) and (`occupied_starts_at` >= `starts_at`) and (`occupied_ends_at` <= `ends_at`) and ((`kind` = _utf8mb4\'ROOM\') or (`slot_id` is not null)))) |
| booking_items | ck_items_outcome | (`outcome` in (_utf8mb4\'UNRESOLVED\',_utf8mb4\'SERVED\',_utf8mb4\'PARTIALLY_SERVED\',_utf8mb4\'NOT_SERVED\')) |
| booking_items | ck_items_outcome_actor | ((`outcome` = _utf8mb4\'UNRESOLVED\') or ((`outcome_recorded_by` is not null) and (`outcome_recorded_at` is not null))) |
| booking_items | ck_items_partial | ((`outcome` <> _utf8mb4\'PARTIALLY_SERVED\') or (coalesce(char_length(trim(json_unquote(json_extract(`outcome_detail`,_utf8mb4\'$.served\')))),0) > 0)) |
| booking_items | ck_items_participants | (`participant_count` > 0) |
| booking_items | ck_items_person_quantity | ((`pricing_type` <> _utf8mb4\'PER_PERSON\') or (`quantity` = `participant_count`)) |
| booking_items | ck_items_preparations | json_schema_valid(_utf8mb4\'{"type":"array","maxItems":100,"items":{"type":"object","additionalProperties":false,"required":["key","name","required_quantity","prepared_quantity","unit","status","recorded_by","recorded_at"],"properties":{"key":{"type":"string","minLength":1,"maxLength":64},"name":{"type":"string","minLength":1,"maxLength":150},"required_quantity":{"type":"number","minimum":0},"prepared_quantity":{"type":"number","minimum":0},"unit":{"type":"string","minLength":1,"maxLength":60},"status":{"enum":["NOT_STARTED","PREPARING","READY","UNAVAILABLE"]},"assignee_note":{"type":"string","maxLength":150},"due_at":{"type":"string","format":"date-time"},"recorded_by":{"type":"string","pattern":"^[1-9][0-9]{0,19}$"},"recorded_at":{"type":"string","format":"date-time"},"note":{"type":"string","maxLength":1000}}}}\',`preparations`) |
| booking_items | ck_items_prices | ((`unit_price_vnd` >= 0) and (`base_amount_vnd` >= 0) and (`addons_amount_vnd` >= 0)) |
| booking_items | ck_items_pricing | (`pricing_type` in (_utf8mb4\'PER_NIGHT\',_utf8mb4\'PER_PERSON\',_utf8mb4\'PER_GROUP\',_utf8mb4\'PER_TRIP\',_utf8mb4\'FIXED_PACKAGE\',_utf8mb4\'PER_HOUR\',_utf8mb4\'PER_UNIT\')) |
| booking_items | ck_items_quantity | (`quantity` > 0) |
| booking_items | ck_items_reason | ((`reason_code` is null) or (`reason_code` in (_utf8mb4\'CUSTOMER_ABSENT\',_utf8mb4\'WEATHER\',_utf8mb4\'PROVIDER_FAILURE\',_utf8mb4\'CUSTOMER_LEFT\',_utf8mb4\'OTHER\'))) |
| booking_items | ck_items_reason_text | ((`outcome` in (_utf8mb4\'UNRESOLVED\',_utf8mb4\'SERVED\')) or ((coalesce(char_length(trim(json_unquote(json_extract(`outcome_detail`,_utf8mb4\'$.reason\')))),0) > 0) and (coalesce(char_length(trim(json_unquote(json_extract(`outcome_detail`,_utf8mb4\'$.unserved\')))),0) > 0))) |
| booking_items | ck_items_requested | ((`requested_snapshot` is null) or (json_type(`requested_snapshot`) = _utf8mb4\'OBJECT\')) |
| booking_items | ck_items_room_addons | ((`kind` <> _utf8mb4\'ROOM\') or ((json_length(`addons_snapshot`) = 0) and (`addons_amount_vnd` = 0))) |
| booking_items | ck_items_room_nights | ((`kind` <> _utf8mb4\'ROOM\') or ((`check_out_date` > `check_in_date`) and (`quantity` = (to_days(`check_out_date`) - to_days(`check_in_date`))))) |
| booking_items | ck_items_snapshot | (json_type(`snapshot`) = _utf8mb4\'OBJECT\') |
| booking_items | ck_items_target | (((`kind` = _utf8mb4\'ROOM\') and (`room_id` is not null) and (`service_id` is null) and (`offer_id` is null) and (`slot_id` is null) and (`check_in_date` is not null) and (`check_out_date` is not null) and (`pricing_type` = _utf8mb4\'PER_NIGHT\') and (`is_exclusive` = 1)) or ((`kind` = _utf8mb4\'SERVICE\') and (`room_id` is null) and (`service_id` is not null) and (`offer_id` is not null) and (`check_in_date` is null) and (`check_out_date` is null) and (`pricing_type` <> _utf8mb4\'PER_NIGHT\'))) |
| booking_items | ck_items_units_integer | ((`pricing_type` <> _utf8mb4\'PER_UNIT\') or (`quantity` = floor(`quantity`))) |
| booking_items | ck_items_unresolved | ((`outcome` <> _utf8mb4\'UNRESOLVED\') or ((`reason_code` is null) and (`outcome_detail` is null) and (`actual_ended_at` is null) and (`outcome_recorded_by` is null) and (`outcome_recorded_at` is null))) |
| booking_obligation_decisions | ck_booking_obligation_amount | ((`refund_vnd` >= 0) and (`compensation_vnd` >= 0) and (json_type(`details`) = _utf8mb4\'OBJECT\')) |
| booking_payment_intents | ck_booking_payment_purpose | (`purpose` in (_utf8mb4\'BOOKING_ADVANCE\',_utf8mb4\'BOOKING_BALANCE\')) |
| booking_payment_intents | ck_booking_payment_required | (`required_vnd` > 0) |
| booking_proposals | ck_booking_proposals_1 | (`version` > 0) |
| booking_proposals | ck_booking_proposals_2 | (`total_vnd` >= 0) |
| booking_proposals | ck_booking_proposals_3 | (`status` in (_utf8mb4\'DRAFT\',_utf8mb4\'SENT\',_utf8mb4\'ACCEPTED\',_utf8mb4\'SUPERSEDED\',_utf8mb4\'REJECTED\',_utf8mb4\'WITHDRAWN\',_utf8mb4\'EXPIRED\',_utf8mb4\'INVALIDATED\')) |
| booking_proposals | ck_booking_proposals_4 | ((`status` <> _utf8mb4\'SENT\') or ((`sent_at` is not null) and (`expires_at` is not null) and (`expires_at` > `sent_at`))) |
| booking_proposals | ck_booking_proposals_5 | ((`status` <> _utf8mb4\'ACCEPTED\') or (`accepted_at` is not null)) |
| booking_proposals | ck_proposals_evidence | ((`acceptance_evidence` is null) or (json_type(`acceptance_evidence`) = _utf8mb4\'OBJECT\')) |
| bookings | ck_bookings_1 | (`source` in (_utf8mb4\'ONLINE\',_utf8mb4\'CUSTOM_PROPOSAL\',_utf8mb4\'OFFLINE\')) |
| bookings | ck_bookings_2 | (`status` in (_utf8mb4\'PENDING\',_utf8mb4\'CONFIRMED\',_utf8mb4\'REJECTED\',_utf8mb4\'EXPIRED\',_utf8mb4\'CANCELLED\',_utf8mb4\'COMPLETED\',_utf8mb4\'NO_SHOW\',_utf8mb4\'INTERRUPTED\')) |
| bookings | ck_bookings_3 | (`last_ends_at` > `first_starts_at`) |
| bookings | ck_bookings_4 | (`total_vnd` >= 0) |
| bookings | ck_bookings_5 | (((`source` = _utf8mb4\'OFFLINE\') and (`customer_user_id` is null) and (`offline_channel` is not null)) or ((`source` <> _utf8mb4\'OFFLINE\') and (`customer_user_id` is not null) and (`offline_channel` is null))) |
| bookings | ck_bookings_6 | (((`source` = _utf8mb4\'CUSTOM_PROPOSAL\') and (`accepted_proposal_id` is not null) and (`schedule_request_id` is not null)) or ((`source` <> _utf8mb4\'CUSTOM_PROPOSAL\') and (`accepted_proposal_id` is null) and (`schedule_request_id` is null))) |
| bookings | ck_bookings_7 | (((`check_in_date` is null) and (`check_out_date` is null)) or ((`check_in_date` is not null) and (`check_out_date` is not null) and (`check_out_date` > `check_in_date`))) |
| bookings | ck_bookings_8 | ((`status` <> _utf8mb4\'PENDING\') or ((`source` = _utf8mb4\'ONLINE\') and (`hold_expires_at` is not null))) |
| bookings | ck_bookings_9 | ((`status` not in (_utf8mb4\'CONFIRMED\',_utf8mb4\'COMPLETED\',_utf8mb4\'NO_SHOW\',_utf8mb4\'INTERRUPTED\')) or (`confirmed_at` is not null)) |
| bookings | ck_bookings_financial_resolution | ((`financial_resolution` is null) or (json_type(`financial_resolution`) = _utf8mb4\'OBJECT\')) |
| categories | ck_categories_1 | (`is_active` in (0,1)) |
| categories | ck_categories_kind | (`kind` in (_utf8mb4\'SERVICE\',_utf8mb4\'PRODUCT\',_utf8mb4\'CONTENT\')) |
| chat_messages | ck_chat_message_image | ((`object_key` is null) = (`storage_provider` is null)) |
| chat_messages | ck_chat_message_payload | (((`body` is not null) + (`object_key` is not null)) = 1) |
| chat_threads | ck_chat_context | (`context_kind` in (_utf8mb4\'BOOKING\',_utf8mb4\'ROOM\',_utf8mb4\'SERVICE\',_utf8mb4\'HOUSEHOLD\',_utf8mb4\'REQUEST\')) |
| complaints | ck_complaints_1 | (`status` in (_utf8mb4\'OPEN\',_utf8mb4\'IN_REVIEW\',_utf8mb4\'RESOLVED\',_utf8mb4\'REJECTED\')) |
| complaints | ck_complaints_2 | ((`booking_id` is null) or (`household_id` is not null)) |
| complaints | ck_complaints_item | ((`item_id` is null) or ((`feedback_kind` = _utf8mb4\'INCIDENT\') and (`booking_id` is not null))) |
| complaints | ck_complaints_kind | (`feedback_kind` in (_utf8mb4\'COMPLAINT\',_utf8mb4\'INCIDENT\')) |
| content_revisions | ck_content_revisions_1 | (`version` > 0) |
| content_revisions | ck_content_revisions_2 | (`schema_version` > 0) |
| content_revisions | ck_content_revisions_3 | (`status` in (_utf8mb4\'DRAFT\',_utf8mb4\'PENDING\',_utf8mb4\'APPROVED\',_utf8mb4\'REJECTED\')) |
| content_revisions | ck_content_revisions_4 | ((`status` not in (_utf8mb4\'APPROVED\',_utf8mb4\'REJECTED\')) or ((`reviewed_by` is not null) and (`reviewed_at` is not null))) |
| content_revisions | ck_content_revisions_5 | ((`status` <> _utf8mb4\'REJECTED\') or ((`review_note` is not null) and (char_length(trim(`review_note`)) > 0))) |
| content_revisions | ck_content_revisions_6 | (`content_type` in (_utf8mb4\'HOUSEHOLD\',_utf8mb4\'ROOM\',_utf8mb4\'SERVICE\',_utf8mb4\'PRODUCT\',_utf8mb4\'ARTICLE\',_utf8mb4\'PLACE\')) |
| content_revisions | ck_content_revisions_7 | (((((((`household_profile_id` is not null) + (`room_id` is not null)) + (`service_id` is not null)) + (`product_id` is not null)) + (`article_id` is not null)) + (`place_id` is not null)) = 1) |
| content_revisions | ck_content_revisions_8 | (((`content_type` = _utf8mb4\'HOUSEHOLD\') and (`household_profile_id` is not null)) or ((`content_type` = _utf8mb4\'ROOM\') and (`room_id` is not null)) or ((`content_type` = _utf8mb4\'SERVICE\') and (`service_id` is not null)) or ((`content_type` = _utf8mb4\'PRODUCT\') and (`product_id` is not null)) or ((`content_type` = _utf8mb4\'ARTICLE\') and (`article_id` is not null)) or ((`content_type` = _utf8mb4\'PLACE\') and (`place_id` is not null))) |
| cooperation_agreements | ck_cooperation_term_dates | ((`ends_at` > `accepted_at`) and (char_length(`body_snapshot`) > 0)) |
| cooperation_fee_months | ck_cooperation_month | ((`month_no` between 1 and 12) and (`anchor_day` between 1 and 31) and (`amount_vnd` > 0) and (`ends_at` > `starts_at`) and ((`recognized_at` is null) or (`recognized_at` >= `ends_at`))) |
| cooperation_invoices | ck_cooperation_invoice | ((`term_months` in (1,3,6,12)) and (`monthly_fee_vnd` > 0)) |
| cooperation_profiles | ck_cooperation_payout | (((`payout_verified_by` is null) and (`payout_verified_at` is null)) or ((`payout_verified_by` is not null) and (`payout_verified_at` is not null) and (`payout_cipher` is not null))) |
| cooperation_profiles | ck_cooperation_state | (`operation_status` in (_utf8mb4\'NORMAL\',_utf8mb4\'PAUSED\',_utf8mb4\'SUSPENDED\',_utf8mb4\'TERMINATED\')) |
| cooperation_terms | ck_cooperation_terms | ((`source` in (_utf8mb4\'DEMO\',_utf8mb4\'SEPAY_SANDBOX\',_utf8mb4\'PLATFORM_VERIFIED\')) and (char_length(`body`) > 0)) |
| cultural_articles | ck_articles_category | (`category_kind` = _utf8mb4\'CONTENT\') |
| cultural_articles | ck_articles_kind | (`content_kind` in (_utf8mb4\'CULTURE\',_utf8mb4\'PLACE_STORY\',_utf8mb4\'PRODUCT_ORIGIN\',_utf8mb4\'EXPERIENCE_GUIDE\')) |
| cultural_articles | ck_cultural_articles_1 | (`visibility` in (_utf8mb4\'VISIBLE\',_utf8mb4\'HIDDEN\')) |
| customer_home_banners | ck_home_banner_target | (`target` in (_utf8mb4\'all\',_utf8mb4\'rooms\',_utf8mb4\'services\',_utf8mb4\'meals\',_utf8mb4\'products\',_utf8mb4\'households\',_utf8mb4\'places\')) |
| customer_home_banners | ck_home_banner_window | ((`starts_at` is null) or (`ends_at` is null) or (`starts_at` < `ends_at`)) |
| deposit_credit_movements | ck_credit_movements_amount | (`amount_vnd` > 0) |
| deposit_credit_movements | ck_credit_movements_consent | (json_type(`consent_snapshot`) = _utf8mb4\'OBJECT\') |
| deposit_credit_movements | ck_credit_movements_kind | (((`movement_kind` = _utf8mb4\'APPLY\') and (`restores_movement_id` is null)) or ((`movement_kind` = _utf8mb4\'RESTORE\') and (`restores_movement_id` is not null))) |
| deposit_credit_movements | ck_credit_movements_operation | (char_length(trim(`operation_key`)) > 0) |
| deposit_credit_movements | ck_credit_movements_reason | (char_length(trim(`reason`)) > 0) |
| deposit_credits | ck_credits_amount | (`amount_vnd` > 0) |
| deposit_credits | ck_credits_beneficiary | (json_type(`beneficiary_snapshot`) = _utf8mb4\'OBJECT\') |
| deposit_credits | ck_credits_expiry | (((`no_expiry_agreed` = 1) and (`expires_at` is null)) or ((`no_expiry_agreed` = 0) and (`expires_at` is not null) and (`expires_at` > `agreed_at`))) |
| deposit_credits | ck_credits_operation | (char_length(trim(`operation_key`)) > 0) |
| deposit_credits | ck_credits_source | ((`source_type` = _utf8mb4\'RECEIPT\') and (`source_purpose` = _utf8mb4\'DEPOSIT\')) |
| deposit_credits | ck_credits_status | (`status` in (_utf8mb4\'ACTIVE\',_utf8mb4\'SUSPENDED\',_utf8mb4\'EXPIRED\',_utf8mb4\'CLOSED\')) |
| deposit_credits | ck_credits_terms | (json_type(`terms_snapshot`) = _utf8mb4\'OBJECT\') |
| finance_books | ck_finance_book_subject | (((`source` in (_utf8mb4\'DEMO\',_utf8mb4\'SEPAY_SANDBOX\',_utf8mb4\'PLATFORM_VERIFIED\')) and (`booking_id` is not null) and (`household_id` is null) and (`subject_ref` = concat(_utf8mb4\'BOOKING:\',`booking_id`))) or ((`source` in (_utf8mb4\'DEMO\',_utf8mb4\'SEPAY_SANDBOX\',_utf8mb4\'PLATFORM_VERIFIED\')) and (`booking_id` is null) and (`household_id` is not null) and (`subject_ref` = concat(_utf8mb4\'HOUSEHOLD:\',`household_id`))) or ((`source` in (_utf8mb4\'DEMO\',_utf8mb4\'SEPAY_SANDBOX\',_utf8mb4\'PLATFORM_VERIFIED\')) and (`booking_id` is null) and (`household_id` is null) and (`subject_ref` = _utf8mb4\'UNMATCHED\') and (`policy_id` is null)) or ((`source` in (_utf8mb4\'DEMO\',_utf8mb4\'PLATFORM_OWN\')) and (`booking_id` is null) and (`household_id` is null) and (`subject_ref` = _utf8mb4\'PLATFORM\') and (`policy_id` is null))) |
| finance_debt_movements | ck_debt_movement | ((`kind` in (_utf8mb4\'RESERVE\',_utf8mb4\'REPAYMENT\',_utf8mb4\'OFFSET\')) and (`amount_vnd` > 0) and (`replenished_vnd` between 0 and `amount_vnd`) and ((`kind` <> _utf8mb4\'RESERVE\') or (`replenished_vnd` = 0))) |
| finance_debt_offset_consents | ck_debt_consent | ((`booking_id` <> `earning_booking_id`) and (`amount_vnd` > 0)) |
| finance_journal | ck_finance_journal_accounts | ((`from_account` in (_utf8mb4\'FUNDING_INPUT\',_utf8mb4\'DEBT_CONTROL\',_utf8mb4\'UNALLOCATED\',_utf8mb4\'PENDING_SERVICE\',_utf8mb4\'REFUND_DUE\',_utf8mb4\'HOUSEHOLD_DUE\',_utf8mb4\'DISPUTED\',_utf8mb4\'PLATFORM_FEE\',_utf8mb4\'DEBT\',_utf8mb4\'PLATFORM_FUNDS\',_utf8mb4\'REFUND_RESERVED\',_utf8mb4\'PAYOUT_RESERVED\',_utf8mb4\'TREASURY_INPUT\',_utf8mb4\'PROMOTION_RESERVED\',_utf8mb4\'VOUCHER_CREDIT\')) and (`to_account` in (_utf8mb4\'DEBT_CONTROL\',_utf8mb4\'UNALLOCATED\',_utf8mb4\'PENDING_SERVICE\',_utf8mb4\'REFUND_DUE\',_utf8mb4\'HOUSEHOLD_DUE\',_utf8mb4\'DISPUTED\',_utf8mb4\'PLATFORM_FEE\',_utf8mb4\'DEBT\',_utf8mb4\'PLATFORM_FUNDS\',_utf8mb4\'REFUND_RESERVED\',_utf8mb4\'PAYOUT_RESERVED\',_utf8mb4\'REFUND_SENT\',_utf8mb4\'PAYOUT_SENT\',_utf8mb4\'TREASURY_OUT\',_utf8mb4\'PROMOTION_RESERVED\',_utf8mb4\'VOUCHER_CREDIT\')) and ((`from_account` <> _utf8mb4\'FUNDING_INPUT\') or (`to_account` in (_utf8mb4\'UNALLOCATED\',_utf8mb4\'PLATFORM_FUNDS\'))) and ((`from_account` <> _utf8mb4\'TREASURY_INPUT\') or (`to_account` in (_utf8mb4\'REFUND_DUE\',_utf8mb4\'PLATFORM_FUNDS\',_utf8mb4\'VOUCHER_CREDIT\'))) and ((`to_account` <> _utf8mb4\'TREASURY_OUT\') or (`from_account` in (_utf8mb4\'PLATFORM_FUNDS\',_utf8mb4\'UNALLOCATED\',_utf8mb4\'HOUSEHOLD_DUE\',_utf8mb4\'PROMOTION_RESERVED\'))) and ((`to_account` <> _utf8mb4\'PROMOTION_RESERVED\') or (`from_account` = _utf8mb4\'PLATFORM_FUNDS\')) and ((`from_account` <> _utf8mb4\'PROMOTION_RESERVED\') or (`to_account` in (_utf8mb4\'PLATFORM_FUNDS\',_utf8mb4\'TREASURY_OUT\'))) and ((`to_account` <> _utf8mb4\'VOUCHER_CREDIT\') or (`from_account` = _utf8mb4\'TREASURY_INPUT\')) and ((`from_account` <> _utf8mb4\'VOUCHER_CREDIT\') or (`to_account` in (_utf8mb4\'PLATFORM_FEE\',_utf8mb4\'HOUSEHOLD_DUE\'))) and ((`to_account` <> _utf8mb4\'REFUND_SENT\') or (`from_account` = _utf8mb4\'REFUND_RESERVED\')) and ((`to_account` <> _utf8mb4\'PAYOUT_SENT\') or (`from_account` = _utf8mb4\'PAYOUT_RESERVED\')) and (((`from_account` not in (_utf8mb4\'DEBT_CONTROL\',_utf8mb4\'DEBT\')) and (`to_account` not in (_utf8mb4\'DEBT_CONTROL\',_utf8mb4\'DEBT\'))) or ((`from_account` = _utf8mb4\'DEBT_CONTROL\') and (`to_account` = _utf8mb4\'DEBT\')) or ((`from_account` = _utf8mb4\'DEBT\') and (`to_account` = _utf8mb4\'DEBT_CONTROL\')))) |
| finance_journal | ck_finance_journal_amount | ((`amount_vnd` > 0) and (`from_account` <> `to_account`) and (char_length(`event_key`) > 0) and (char_length(`source_reference`) > 0) and (char_length(`reason`) > 0)) |
| finance_mock_outbound_transfers | ck_mock_outbound_outcome | (((`outcome` = _utf8mb4\'TRANSFERRED\') and (`amount_vnd` > 0)) or ((`outcome` = _utf8mb4\'FAILED\') and (`amount_vnd` = 0))) |
| finance_outbound_lines | ck_outbound_line_amount | (`amount_vnd` > 0) |
| finance_outbound_orders | ck_outbound_claim | ((`claimed_by` is null) = (`claimed_at` is null)) |
| finance_outbound_orders | ck_outbound_kind | ((`source` = _utf8mb4\'DEMO\') and (`kind` in (_utf8mb4\'REFUND\',_utf8mb4\'PAYOUT\')) and (`amount_vnd` > 0) and (`recipient_version` > 0)) |
| finance_outbound_orders | ck_outbound_state | (`status` in (_utf8mb4\'READY\',_utf8mb4\'EXECUTING\',_utf8mb4\'RECONCILING\',_utf8mb4\'BLOCKED\',_utf8mb4\'UNKNOWN\',_utf8mb4\'MISMATCH\',_utf8mb4\'FAILED\',_utf8mb4\'CANCELLED\',_utf8mb4\'COMPLETED\')) |
| finance_platform_expense_events | ck_platform_expense_event | (`kind` in (_utf8mb4\'PAID\',_utf8mb4\'VOID\')) |
| finance_platform_expenses | ck_platform_expense | ((`source` in (_utf8mb4\'DEMO\',_utf8mb4\'SEPAY_SANDBOX\')) and (`amount_vnd` > 0) and (`category` in (_utf8mb4\'INFRASTRUCTURE\',_utf8mb4\'SERVERS\',_utf8mb4\'STORAGE\',_utf8mb4\'MARKETING\',_utf8mb4\'PROMOTION\',_utf8mb4\'SUPPORT\',_utf8mb4\'PAYMENT\',_utf8mb4\'OTHER\'))) |
| finance_policy_versions | ck_finance_policy_source | (`source` in (_utf8mb4\'DEMO\',_utf8mb4\'SEPAY_SANDBOX\',_utf8mb4\'PLATFORM_VERIFIED\')) |
| finance_policy_versions | ck_finance_policy_terms | ((`advance_percent` between 1 and 100) and (`payment_minutes` between 1 and 1440) and (`monthly_fee_vnd` >= 0) and (`transaction_fee_bps` <= 10000) and (`agreement_months` between 1 and 120)) |
| finance_refund_recipients | ck_refund_recipient_review | ((`version` > 0) and (((`verified_by` is null) and (`verified_at` is null) and (`verification_note` is null)) or ((`verified_by` is not null) and (`verified_at` is not null) and (`verification_note` is not null)))) |
| finance_reservations | ck_finance_reservation_kind | ((`kind` in (_utf8mb4\'REFUND\',_utf8mb4\'PAYOUT\')) and (`amount_vnd` > 0) and (char_length(`request_key`) > 0)) |
| finance_reservations | ck_finance_reservation_release | (((`released_at` is null) and (`released_by` is null)) or ((`released_at` is not null) and (`released_by` is not null) and (`released_at` >= `created_at`))) |
| finance_reservations | ck_finance_reservation_spent | ((`spent_at` is null) or ((`released_at` is null) and (`spent_at` >= `created_at`))) |
| finance_settlements | ck_settlement_money | ((`version` > 0) and (`service_vnd` >= 0) and (`fee_bps` <= 10000) and (`fee_vnd` between 0 and `service_vnd`) and (`compensation_vnd` >= 0) and (`refund_vnd` >= 0) and (`debt_vnd` >= 0)) |
| finance_voucher_uses | ck_finance_voucher_use | ((`reserved_vnd` > 0) and (`spent_vnd` between 0 and `reserved_vnd`) and (`state` in (_utf8mb4\'HELD\',_utf8mb4\'USED\',_utf8mb4\'RELEASED\')) and ((`state` = _utf8mb4\'USED\') or (`spent_vnd` = 0))) |
| finance_vouchers | ck_finance_voucher_config | ((`sponsor` in (_utf8mb4\'HOUSEHOLD\',_utf8mb4\'PLATFORM\')) and (`kind` in (_utf8mb4\'FIXED\',_utf8mb4\'PERCENT\')) and (`value_vnd` > 0) and ((`kind` <> _utf8mb4\'PERCENT\') or (`value_vnd` <= 100)) and (`max_discount_vnd` > 0) and (`minimum_vnd` > 0) and (`budget_vnd` > 0) and (`use_limit` > 0) and (`ends_at` > `starts_at`)) |
| financial_entries | ck_finance_agreement | (((`entry_type` in (_utf8mb4\'REFUND\',_utf8mb4\'REFUND_ADJUSTMENT\')) and (`agreement_id` is not null)) or ((`entry_type` not in (_utf8mb4\'REFUND\',_utf8mb4\'REFUND_ADJUSTMENT\')) and (`agreement_id` is null))) |
| financial_entries | ck_finance_amount | (((`entry_type` = _utf8mb4\'REFUND_ADJUSTMENT\') and (`amount_vnd` <> 0)) or ((`entry_type` <> _utf8mb4\'REFUND_ADJUSTMENT\') and (`amount_vnd` > 0))) |
| financial_entries | ck_finance_booking | (((`entry_type` in (_utf8mb4\'OTHER_INCOME\',_utf8mb4\'EXPENSE\')) and (`booking_id` is null) and (`deposit_credit_id` is null)) or ((`entry_type` = _utf8mb4\'RECEIPT\') and (`booking_id` is not null) and (`deposit_credit_id` is null)) or ((`entry_type` in (_utf8mb4\'REFUND\',_utf8mb4\'REFUND_AGREEMENT\',_utf8mb4\'REFUND_ADJUSTMENT\')) and (((`booking_id` is not null) + (`deposit_credit_id` is not null)) = 1))) |
| financial_entries | ck_finance_evidence | ((`evidence` is null) or (json_type(`evidence`) = _utf8mb4\'OBJECT\')) |
| financial_entries | ck_finance_note | (char_length(trim(`note`)) > 0) |
| financial_entries | ck_finance_payment | (((`entry_type` in (_utf8mb4\'REFUND_AGREEMENT\',_utf8mb4\'REFUND_ADJUSTMENT\')) and (`payment_method` is null) and (`reverses_entry_id` is null)) or ((`entry_type` not in (_utf8mb4\'REFUND_AGREEMENT\',_utf8mb4\'REFUND_ADJUSTMENT\')) and (`payment_method` is not null) and (`payment_method` in (_utf8mb4\'CASH\',_utf8mb4\'BANK_TRANSFER\',_utf8mb4\'OTHER\')))) |
| financial_entries | ck_finance_receipt | (((`entry_type` = _utf8mb4\'RECEIPT\') and (`receipt_purpose` is not null) and (`receipt_purpose` in (_utf8mb4\'DEPOSIT\',_utf8mb4\'BALANCE\'))) or ((`entry_type` <> _utf8mb4\'RECEIPT\') and (`receipt_purpose` is null))) |
| financial_entries | ck_finance_type | (`entry_type` in (_utf8mb4\'RECEIPT\',_utf8mb4\'REFUND\',_utf8mb4\'OTHER_INCOME\',_utf8mb4\'EXPENSE\',_utf8mb4\'REFUND_AGREEMENT\',_utf8mb4\'REFUND_ADJUSTMENT\')) |
| fulfillment_events | ck_fulfillment_event_details | ((`details` is null) or (json_type(`details`) = _utf8mb4\'OBJECT\')) |
| fulfillment_policies | ck_fulfillment_policy_terms | (json_type(`terms`) = _utf8mb4\'OBJECT\') |
| household_expenses | ck_expense_amount | (`amount_vnd` > 0) |
| households | ck_households_1 | (`approval_status` in (_utf8mb4\'DRAFT\',_utf8mb4\'PENDING\',_utf8mb4\'APPROVED\',_utf8mb4\'REJECTED\',_utf8mb4\'REVOKED\')) |
| households | ck_households_2 | (`visibility` in (_utf8mb4\'VISIBLE\',_utf8mb4\'HIDDEN\')) |
| idempotency_keys | ck_idempotency_keys_1 | (`response_status` between 200 and 599) |
| item_resource_usages | ck_usages_quantity | (`quantity` > 0) |
| item_resource_usages | ck_usages_rule | (json_type(`rule_snapshot`) = _utf8mb4\'OBJECT\') |
| local_products | ck_local_products_1 | ((`reference_price_vnd` is null) or (`reference_price_vnd` >= 0)) |
| local_products | ck_local_products_2 | (`supply_status` in (_utf8mb4\'AVAILABLE\',_utf8mb4\'COMING_SOON\',_utf8mb4\'OUT_OF_SEASON\',_utf8mb4\'DISCONTINUED\',_utf8mb4\'CONTACT\')) |
| local_products | ck_local_products_3 | (`visibility` in (_utf8mb4\'VISIBLE\',_utf8mb4\'HIDDEN\')) |
| local_products | ck_products_category_kind | (`category_kind` = _utf8mb4\'PRODUCT\') |
| payment_claims | ck_claim_type | ((`source` in (_utf8mb4\'DEMO\',_utf8mb4\'SEPAY_SANDBOX\',_utf8mb4\'PLATFORM_VERIFIED\')) and (`amount_vnd` > 0) and (((`purpose` in (_utf8mb4\'BOOKING_ADVANCE\',_utf8mb4\'BOOKING_BALANCE\',_utf8mb4\'BOOKING_ADJUSTMENT\')) and (`booking_id` is not null)) or ((`purpose` in (_utf8mb4\'HOUSEHOLD_FEE\',_utf8mb4\'DEBT_REPAYMENT\')) and (`booking_id` is null)))) |
| payment_intents | ck_new_payment_intent | ((`requested_vnd` > 0) and (`intent_mode` in (_utf8mb4\'STANDARD\',_utf8mb4\'FULL\'))) |
| payment_receipts | ck_provider_amount | ((`received_vnd` > 0) and (`applied_vnd` between 0 and `received_vnd`)) |
| payment_receipts | ck_provider_source | (((`source` = _utf8mb4\'DEMO\') and (`provider` = _utf8mb4\'MOCK\')) or ((`source` = _utf8mb4\'SEPAY_SANDBOX\') and (`provider` = _utf8mb4\'SEPAY\')) or ((`source` = _utf8mb4\'PLATFORM_VERIFIED\') and (`provider` = _utf8mb4\'SEPAY\'))) |
| payment_receipts | ck_receipt_disposition | (`disposition` in (_utf8mb4\'RECEIVED\',_utf8mb4\'APPLIED\',_utf8mb4\'EXCESS\',_utf8mb4\'UNMATCHED\',_utf8mb4\'INELIGIBLE\',_utf8mb4\'LATE\')) |
| places | ck_places_supply | (`supply_status` in (_utf8mb4\'AVAILABLE\',_utf8mb4\'PAUSED\',_utf8mb4\'RETIRED\')) |
| places | ck_places_visibility | (`visibility` in (_utf8mb4\'VISIBLE\',_utf8mb4\'HIDDEN\')) |
| product_inquiries | ck_product_inquiries_1 | (`status` in (_utf8mb4\'OPEN\',_utf8mb4\'ANSWERED\',_utf8mb4\'CLOSED\')) |
| reservation_sets | ck_reservation_sets_1 | (`status` in (_utf8mb4\'DRAFT\',_utf8mb4\'HELD\',_utf8mb4\'COMMITTED\',_utf8mb4\'RELEASED\')) |
| reservation_sets | ck_reservation_sets_2 | ((`booking_id` is not null) or (`proposal_id` is not null)) |
| reservation_sets | ck_reservation_sets_3 | ((`status` <> _utf8mb4\'HELD\') or ((`hold_started_at` is not null) and (`expires_at` is not null) and (`expires_at` > `hold_started_at`) and ((`purpose` = _utf8mb4\'RESCHEDULE\') or (((`booking_id` is not null) + (`proposal_id` is not null)) = 1)))) |
| reservation_sets | ck_reservation_sets_4 | ((`status` <> _utf8mb4\'COMMITTED\') or (`booking_id` is not null)) |
| reservation_sets | ck_reservation_sets_5 | ((`status` <> _utf8mb4\'RELEASED\') or (`released_at` is not null)) |
| reservation_sets | ck_sets_active_release | ((`status` = _utf8mb4\'RELEASED\') or (`released_at` is null)) |
| reservation_sets | ck_sets_active_snapshot | ((`status` not in (_utf8mb4\'HELD\',_utf8mb4\'COMMITTED\')) or ((`total_vnd` is not null) and (`terms_snapshot` is not null) and (`first_starts_at` is not null) and (`last_ends_at` is not null))) |
| reservation_sets | ck_sets_draft | ((`status` <> _utf8mb4\'DRAFT\') or ((`proposal_id` is not null) and ((`purpose` = _utf8mb4\'RESCHEDULE\') or (`booking_id` is null)) and (`hold_started_at` is null) and (`expires_at` is null) and (`released_at` is null))) |
| reservation_sets | ck_sets_evidence | ((`acceptance_evidence` is null) or (json_type(`acceptance_evidence`) = _utf8mb4\'OBJECT\')) |
| reservation_sets | ck_sets_interval | (((`first_starts_at` is null) and (`last_ends_at` is null)) or ((`first_starts_at` is not null) and (`last_ends_at` is not null) and (`last_ends_at` > `first_starts_at`))) |
| reservation_sets | ck_sets_money | ((`total_vnd` is null) or (`total_vnd` >= 0)) |
| reservation_sets | ck_sets_purpose | (((`purpose` = _utf8mb4\'INITIAL\') and (`base_set_id` is null)) or ((`purpose` = _utf8mb4\'RESCHEDULE\') and (`base_set_id` is not null) and (`booking_id` is not null) and (`proposal_id` is not null) and (`version` > 1))) |
| reservation_sets | ck_sets_terms | ((`terms_snapshot` is null) or (json_type(`terms_snapshot`) = _utf8mb4\'OBJECT\')) |
| reservation_sets | ck_sets_version | (`version` > 0) |
| resource_handovers | ck_handovers_condition | (char_length(trim(`condition_note`)) > 0) |
| resource_handovers | ck_handovers_kind | (((`event_kind` = _utf8mb4\'ISSUE\') and (`returns_event_id` is null)) or ((`event_kind` = _utf8mb4\'RETURN\') and (`returns_event_id` is not null))) |
| resource_handovers | ck_handovers_operation | (char_length(trim(`operation_key`)) > 0) |
| resource_handovers | ck_handovers_quantity | (`quantity` > 0) |
| resources | ck_resources_1 | (`resource_type` in (_utf8mb4\'SINGLE\',_utf8mb4\'POOL\')) |
| resources | ck_resources_2 | (`total_quantity` > 0) |
| resources | ck_resources_3 | ((`resource_type` <> _utf8mb4\'SINGLE\') or (`total_quantity` = 1)) |
| resources | ck_resources_4 | ((`max_people_per_unit` is null) or (`max_people_per_unit` > 0)) |
| reviews | ck_reviews_1 | (`rating` between 1 and 5) |
| reviews | ck_reviews_2 | ((`hidden_at` is null) or ((`hidden_by` is not null) and (`hidden_reason` is not null))) |
| reviews | ck_reviews_moderation | (`moderation_status` in (_utf8mb4\'PENDING\',_utf8mb4\'APPROVED\',_utf8mb4\'REJECTED\',_utf8mb4\'HIDDEN\')) |
| reviews | ck_reviews_reply | (((`reply_text` is null) and (`reply_status` is null) and (`replied_by` is null) and (`replied_at` is null)) or ((`reply_text` is not null) and (char_length(trim(`reply_text`)) > 0) and (`reply_status` in (_utf8mb4\'PENDING\',_utf8mb4\'APPROVED\',_utf8mb4\'REJECTED\',_utf8mb4\'HIDDEN\')) and (`replied_by` is not null) and (`replied_at` is not null))) |
| revision_media | ck_revision_media_cover | (`is_cover` in (0,1)) |
| revision_media | ck_revision_media_size | (`size_bytes` > 0) |
| rooms | ck_rooms_1 | (`max_guests` > 0) |
| rooms | ck_rooms_2 | (`nightly_price_vnd` >= 0) |
| rooms | ck_rooms_3 | ((`check_in_time` >= \'00:00:00\') and (`check_in_time` < \'24:00:00\')) |
| rooms | ck_rooms_4 | ((`check_out_time` >= \'00:00:00\') and (`check_out_time` < \'24:00:00\')) |
| rooms | ck_rooms_5 | (`supply_status` in (_utf8mb4\'AVAILABLE\',_utf8mb4\'PAUSED\',_utf8mb4\'RETIRED\')) |
| rooms | ck_rooms_6 | (`visibility` in (_utf8mb4\'VISIBLE\',_utf8mb4\'HIDDEN\')) |
| rooms | ck_rooms_terms | ((`terms` is null) or (json_type(`terms`) = _utf8mb4\'OBJECT\')) |
| schedule_requests | ck_requests_cancel | ((`request_kind` <> _utf8mb4\'BOOKING_CANCEL\') or ((`base_reservation_set_id` is not null) and (`status` in (_utf8mb4\'OPEN\',_utf8mb4\'ACCEPTED\',_utf8mb4\'WITHDRAWN\',_utf8mb4\'CLOSED\')) and (`first_hold_started_at` is null) and (`initial_hold_deadline` is null))) |
| schedule_requests | ck_requests_contact | ((`contact_snapshot` is null) or (json_type(`contact_snapshot`) = _utf8mb4\'OBJECT\')) |
| schedule_requests | ck_requests_customer | ((`customer_user_id` is not null) or ((`request_kind` in (_utf8mb4\'BOOKING_CHANGE\',_utf8mb4\'BOOKING_CANCEL\')) and (`created_by` is not null) and (`contact_snapshot` is not null))) |
| schedule_requests | ck_requests_kind | (`request_kind` in (_utf8mb4\'PRIVATE_SCHEDULE\',_utf8mb4\'SERVICE_INQUIRY\',_utf8mb4\'BOOKING_CHANGE\',_utf8mb4\'BOOKING_CANCEL\')) |
| schedule_requests | ck_requests_target | (((`request_kind` in (_utf8mb4\'BOOKING_CHANGE\',_utf8mb4\'BOOKING_CANCEL\')) and (`booking_id` is not null) and (`service_id` is null)) or ((`request_kind` = _utf8mb4\'SERVICE_INQUIRY\') and (`booking_id` is null) and (`service_id` is not null)) or ((`request_kind` = _utf8mb4\'PRIVATE_SCHEDULE\') and (`booking_id` is null) and (`service_id` is null))) |
| schedule_requests | ck_schedule_requests_1 | (`status` in (_utf8mb4\'OPEN\',_utf8mb4\'PROPOSED\',_utf8mb4\'ANSWERED\',_utf8mb4\'ACCEPTED\',_utf8mb4\'DECLINED\',_utf8mb4\'WITHDRAWN\',_utf8mb4\'EXPIRED\',_utf8mb4\'CLOSED\')) |
| schedule_requests | ck_schedule_requests_2 | (((`first_hold_started_at` is null) and (`initial_hold_deadline` is null)) or ((`first_hold_started_at` is not null) and (`initial_hold_deadline` is not null) and (`initial_hold_deadline` > `first_hold_started_at`))) |
| service_offers | ck_offers_addons | json_schema_valid(_utf8mb4\'{"type":"object","additionalProperties":false,"required":["schema_version","items"],"properties":{"schema_version":{"enum":[1]},"items":{"type":"array","maxItems":32,"items":{"type":"object","additionalProperties":false,"required":["key","name","unit_price_vnd","max_quantity","is_active"],"properties":{"key":{"type":"string","pattern":"^[A-Za-z0-9_-]{1,64}$"},"name":{"type":"string","minLength":1,"maxLength":150},"unit_price_vnd":{"type":"integer","minimum":0,"maximum":999999999999999},"max_quantity":{"type":"integer","minimum":1,"maximum":100000},"is_active":{"type":"boolean"}}}}}}\',`addons`) |
| service_offers | ck_service_offers_1 | (`participation_mode` in (_utf8mb4\'SHARED\',_utf8mb4\'EXCLUSIVE\')) |
| service_offers | ck_service_offers_2 | (`pricing_type` in (_utf8mb4\'PER_PERSON\',_utf8mb4\'PER_GROUP\',_utf8mb4\'PER_TRIP\',_utf8mb4\'FIXED_PACKAGE\',_utf8mb4\'PER_HOUR\',_utf8mb4\'PER_UNIT\')) |
| service_offers | ck_service_offers_3 | (`unit_price_vnd` >= 0) |
| service_offers | ck_service_offers_4 | ((`min_participants` > 0) and (`max_participants` >= `min_participants`)) |
| service_offers | ck_service_offers_5 | ((`max_units` is null) or (`max_units` > 0)) |
| service_offers | ck_service_offers_6 | ((`participants_per_unit` is null) or (`participants_per_unit` > 0)) |
| service_offers | ck_service_offers_7 | (`is_active` in (0,1)) |
| service_slots | ck_service_slots_1 | (`ends_at` > `starts_at`) |
| service_slots | ck_service_slots_2 | (`person_capacity` > 0) |
| service_slots | ck_service_slots_3 | (`visibility` in (_utf8mb4\'PUBLIC\',_utf8mb4\'PRIVATE\')) |
| service_slots | ck_service_slots_4 | (`sales_status` in (_utf8mb4\'DRAFT\',_utf8mb4\'OPEN\',_utf8mb4\'CLOSED\',_utf8mb4\'CANCELLED\')) |
| service_slots | ck_service_slots_5 | ((`visibility` <> _utf8mb4\'PRIVATE\') or (`sales_status` <> _utf8mb4\'OPEN\')) |
| service_slots | ck_slots_confirmation_pair | ((`readiness_confirmed_by` is null) = (`readiness_confirmed_at` is null)) |
| service_slots | ck_slots_confirmed | ((`readiness_status` <> _utf8mb4\'CONFIRMED\') or ((`readiness_confirmed_by` is not null) and (`readiness_confirmed_at` is not null))) |
| service_slots | ck_slots_readiness | (`readiness_status` in (_utf8mb4\'AWAITING_CONFIRMATION\',_utf8mb4\'CONFIRMED\',_utf8mb4\'UNAVAILABLE\')) |
| services | ck_services_1 | (`default_duration_minutes` > 0) |
| services | ck_services_2 | (`supply_status` in (_utf8mb4\'AVAILABLE\',_utf8mb4\'PAUSED\',_utf8mb4\'RETIRED\')) |
| services | ck_services_3 | (`visibility` in (_utf8mb4\'VISIBLE\',_utf8mb4\'HIDDEN\')) |
| services | ck_services_category_kind | (`category_kind` = _utf8mb4\'SERVICE\') |
| slot_offer_resource_rules | ck_slot_offer_resource_rules_1 | (`usage_basis` in (_utf8mb4\'SHARED_ONCE\',_utf8mb4\'PER_PERSON\',_utf8mb4\'PER_GROUP\',_utf8mb4\'PER_UNIT\',_utf8mb4\'FIXED\')) |
| slot_offer_resource_rules | ck_slot_offer_resource_rules_2 | (`units_required` > 0) |
| slot_offer_resource_rules | ck_slot_offer_resource_rules_3 | ((`max_people_per_unit` is null) or (`max_people_per_unit` > 0)) |
| slot_offers | ck_slot_offers_1 | (`is_enabled` in (0,1)) |
| slot_offers | ck_slot_offers_2 | ((`price_override_vnd` is null) or (`price_override_vnd` >= 0)) |
| slot_resource_assignments | ck_assignment_buffers | ((`preparation_minutes` <= 10080) and (`cleanup_minutes` <= 10080)) |
| slot_resource_assignments | ck_slot_resource_assignments_1 | (`quantity` > 0) |
| slot_resource_assignments | ck_slot_resource_assignments_2 | (`allocation_mode` in (_utf8mb4\'SESSION_SHARED\',_utf8mb4\'PER_BOOKING_QUOTA\')) |
| user_notification_preferences | ck_notification_preferences | ((`chat_badge` in (0,1)) and (`notification_badge` in (0,1))) |
| users | ck_users_1 | (`role` in (_utf8mb4\'CUSTOMER\',_utf8mb4\'HOUSEHOLD\',_utf8mb4\'ADMIN\')) |
| users | ck_users_2 | (`status` in (_utf8mb4\'ACTIVE\',_utf8mb4\'BLOCKED\')) |
