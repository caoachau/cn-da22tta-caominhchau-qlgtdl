CREATE TABLE fulfillment_policies (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  effective_at DATETIME(6) NOT NULL,
  terms JSON NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_fulfillment_policy_effective (effective_at),
  CONSTRAINT ck_fulfillment_policy_terms CHECK (JSON_TYPE(terms)='OBJECT')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE booking_fulfillment (
  booking_id BIGINT UNSIGNED NOT NULL,
  reservation_set_id BIGINT UNSIGNED NOT NULL,
  code_digest CHAR(64) NULL,
  code_expires_at DATETIME(6) NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  checked_in_at DATETIME(6) NULL,
  checked_in_by BIGINT UNSIGNED NULL,
  arrival_method VARCHAR(12) NULL,
  customer_confirmed_at DATETIME(6) NULL,
  household_confirmed_at DATETIME(6) NULL,
  completion_method VARCHAR(24) NULL,
  review_reason VARCHAR(32) NULL,
  reminded_hours TINYINT UNSIGNED NOT NULL DEFAULT 0,
  start_reminded_at DATETIME(6) NULL,
  review_opened_at DATETIME(6) NULL,
  no_show_at DATETIME(6) NULL,
  no_show_reply_due DATETIME(6) NULL,
  no_show_resolved_at DATETIME(6) NULL,
  PRIMARY KEY (booking_id),
  KEY ix_fulfillment_reviews (review_opened_at,booking_id),
  CONSTRAINT ck_fulfillment_code CHECK ((code_digest IS NULL)=(code_expires_at IS NULL) AND attempts<=5),
  CONSTRAINT ck_fulfillment_arrival CHECK ((checked_in_at IS NULL)=(checked_in_by IS NULL)
    AND (arrival_method IS NULL)=(checked_in_at IS NULL) AND (arrival_method IS NULL OR arrival_method IN ('CODE','ADMIN'))),
  CONSTRAINT ck_fulfillment_completion CHECK (completion_method IS NULL OR completion_method IN ('BOTH','CUSTOMER_TIMEOUT','ADMIN')),
  CONSTRAINT ck_fulfillment_reminder CHECK (reminded_hours IN (0,24,48)),
  CONSTRAINT ck_fulfillment_no_show CHECK ((no_show_at IS NULL)=(no_show_reply_due IS NULL)
    AND (no_show_at IS NULL OR no_show_reply_due>no_show_at))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE fulfillment_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id BIGINT UNSIGNED NOT NULL,
  item_id BIGINT UNSIGNED NULL,
  actor_id BIGINT UNSIGNED NULL,
  event_type VARCHAR(32) NOT NULL,
  note VARCHAR(2000) NULL,
  details JSON NULL,
  occurred_at DATETIME(6) NOT NULL,
  PRIMARY KEY (id),
  KEY ix_fulfillment_event_booking (booking_id,id),
  CONSTRAINT ck_fulfillment_event_details CHECK (details IS NULL OR JSON_TYPE(details)='OBJECT')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE booking_disputes (
  complaint_id BIGINT UNSIGNED NOT NULL,
  booking_id BIGINT UNSIGNED NOT NULL,
  item_id BIGINT UNSIGNED NULL,
  issue_type VARCHAR(24) NOT NULL,
  requested_resolution VARCHAR(1000) NOT NULL,
  book_id BIGINT UNSIGNED NULL,
  locked_funds JSON NOT NULL,
  response_text VARCHAR(2000) NULL,
  response_by BIGINT UNSIGNED NULL,
  response_at DATETIME(6) NULL,
  decision VARCHAR(24) NULL,
  PRIMARY KEY (complaint_id),
  KEY ix_booking_disputes_booking (booking_id,complaint_id),
  CONSTRAINT ck_booking_dispute_type CHECK (issue_type IN ('SERVICE','NO_SHOW','CANCELLATION','PAYMENT','OTHER')),
  CONSTRAINT ck_booking_dispute_funds CHECK (JSON_TYPE(locked_funds)='OBJECT'),
  CONSTRAINT ck_booking_dispute_response CHECK ((response_text IS NULL)=(response_by IS NULL) AND (response_at IS NULL)=(response_by IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE booking_obligation_decisions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id BIGINT UNSIGNED NOT NULL,
  book_id BIGINT UNSIGNED NULL,
  actor_id BIGINT UNSIGNED NULL,
  decision_key VARCHAR(90) NOT NULL,
  cause VARCHAR(24) NOT NULL,
  basis_at DATETIME(6) NOT NULL,
  refund_vnd DECIMAL(15,0) NOT NULL,
  compensation_vnd DECIMAL(15,0) NOT NULL,
  details JSON NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_booking_obligation_decision (booking_id,decision_key),
  CONSTRAINT ck_booking_obligation_amount CHECK (refund_vnd>=0 AND compensation_vnd>=0 AND JSON_TYPE(details)='OBJECT')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE fulfillment_policies ADD CONSTRAINT fk_fulfillment_policy_admin FOREIGN KEY (created_by) REFERENCES users (id);
ALTER TABLE booking_fulfillment ADD CONSTRAINT fk_fulfillment_booking FOREIGN KEY (booking_id) REFERENCES bookings (id);
ALTER TABLE booking_fulfillment ADD CONSTRAINT fk_fulfillment_set FOREIGN KEY (reservation_set_id) REFERENCES reservation_sets (id);
ALTER TABLE booking_fulfillment ADD CONSTRAINT fk_fulfillment_checkin_actor FOREIGN KEY (checked_in_by) REFERENCES users (id);
ALTER TABLE fulfillment_events ADD CONSTRAINT fk_fulfillment_event_booking FOREIGN KEY (booking_id) REFERENCES bookings (id);
ALTER TABLE fulfillment_events ADD CONSTRAINT fk_fulfillment_event_item FOREIGN KEY (item_id) REFERENCES booking_items (id);
ALTER TABLE fulfillment_events ADD CONSTRAINT fk_fulfillment_event_actor FOREIGN KEY (actor_id) REFERENCES users (id);
ALTER TABLE booking_disputes ADD CONSTRAINT fk_booking_dispute_complaint FOREIGN KEY (complaint_id) REFERENCES complaints (id);
ALTER TABLE booking_disputes ADD CONSTRAINT fk_booking_dispute_booking FOREIGN KEY (booking_id) REFERENCES bookings (id);
ALTER TABLE booking_disputes ADD CONSTRAINT fk_booking_dispute_item FOREIGN KEY (item_id) REFERENCES booking_items (id);
ALTER TABLE booking_disputes ADD CONSTRAINT fk_booking_dispute_book FOREIGN KEY (book_id) REFERENCES finance_books (id);
ALTER TABLE booking_disputes ADD CONSTRAINT fk_booking_dispute_response_actor FOREIGN KEY (response_by) REFERENCES users (id);
ALTER TABLE booking_obligation_decisions ADD CONSTRAINT fk_booking_obligation_booking FOREIGN KEY (booking_id) REFERENCES bookings (id);
ALTER TABLE booking_obligation_decisions ADD CONSTRAINT fk_booking_obligation_book FOREIGN KEY (book_id) REFERENCES finance_books (id);
ALTER TABLE booking_obligation_decisions ADD CONSTRAINT fk_booking_obligation_actor FOREIGN KEY (actor_id) REFERENCES users (id);
