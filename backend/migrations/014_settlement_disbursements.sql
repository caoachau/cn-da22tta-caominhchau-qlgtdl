ALTER TABLE finance_journal DROP CHECK ck_finance_journal_accounts,
  ADD CONSTRAINT ck_finance_journal_accounts CHECK (
    from_account IN ('FUNDING_INPUT','DEBT_CONTROL','UNALLOCATED','PENDING_SERVICE','REFUND_DUE','HOUSEHOLD_DUE','DISPUTED','PLATFORM_FEE','DEBT','PLATFORM_FUNDS','REFUND_RESERVED','PAYOUT_RESERVED','TREASURY_INPUT')
    AND to_account IN ('DEBT_CONTROL','UNALLOCATED','PENDING_SERVICE','REFUND_DUE','HOUSEHOLD_DUE','DISPUTED','PLATFORM_FEE','DEBT','PLATFORM_FUNDS','REFUND_RESERVED','PAYOUT_RESERVED','REFUND_SENT','PAYOUT_SENT','TREASURY_OUT')
    AND (from_account <> 'FUNDING_INPUT' OR to_account IN ('UNALLOCATED','PLATFORM_FUNDS'))
    AND (from_account <> 'TREASURY_INPUT' OR to_account IN ('REFUND_DUE','PLATFORM_FUNDS'))
    AND (to_account <> 'TREASURY_OUT' OR from_account IN ('PLATFORM_FUNDS','UNALLOCATED','HOUSEHOLD_DUE'))
    AND (to_account <> 'REFUND_SENT' OR from_account = 'REFUND_RESERVED')
    AND (to_account <> 'PAYOUT_SENT' OR from_account = 'PAYOUT_RESERVED')
    AND ((from_account NOT IN ('DEBT_CONTROL','DEBT') AND to_account NOT IN ('DEBT_CONTROL','DEBT'))
      OR (from_account = 'DEBT_CONTROL' AND to_account = 'DEBT') OR (from_account = 'DEBT' AND to_account = 'DEBT_CONTROL'))
  );

ALTER TABLE finance_reservations ADD COLUMN spent_at DATETIME(6) NULL,
  ADD CONSTRAINT ck_finance_reservation_spent CHECK (spent_at IS NULL OR (released_at IS NULL AND spent_at >= created_at)),
  ADD UNIQUE KEY uq_finance_reservation_book_id (book_id,id);

CREATE TABLE finance_settlements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  book_id BIGINT UNSIGNED NOT NULL,
  booking_id BIGINT UNSIGNED NOT NULL,
  reservation_set_id BIGINT UNSIGNED NOT NULL,
  version INT UNSIGNED NOT NULL,
  request_key VARCHAR(100) NOT NULL COLLATE utf8mb4_bin,
  request_hash CHAR(64) NOT NULL,
  reason VARCHAR(2000) NOT NULL,
  service_vnd DECIMAL(15,0) NOT NULL,
  fee_bps SMALLINT UNSIGNED NOT NULL,
  fee_vnd DECIMAL(15,0) NOT NULL,
  compensation_vnd DECIMAL(15,0) NOT NULL,
  refund_vnd DECIMAL(15,0) NOT NULL,
  debt_vnd DECIMAL(15,0) NOT NULL DEFAULT 0,
  evidence JSON NOT NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_settlement_version (booking_id,version),
  UNIQUE KEY uq_settlement_request (booking_id,request_key),
  UNIQUE KEY uq_settlement_book_id (book_id,id),
  CONSTRAINT ck_settlement_money CHECK (version>0 AND service_vnd>=0 AND fee_bps<=10000 AND fee_vnd BETWEEN 0 AND service_vnd AND compensation_vnd>=0 AND refund_vnd>=0 AND debt_vnd>=0),
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE finance_refund_recipients (
  booking_id BIGINT UNSIGNED NOT NULL,
  version INT UNSIGNED NOT NULL,
  account_sealed VARBINARY(2048) NOT NULL,
  account_hash CHAR(64) NOT NULL,
  last4 VARCHAR(4) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  verified_by BIGINT UNSIGNED NULL,
  verified_at DATETIME(6) NULL,
  verification_note VARCHAR(2000) NULL,
  CONSTRAINT ck_refund_recipient_review CHECK (version>0 AND ((verified_by IS NULL AND verified_at IS NULL AND verification_note IS NULL) OR (verified_by IS NOT NULL AND verified_at IS NOT NULL AND verification_note IS NOT NULL))),
  PRIMARY KEY (booking_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE finance_outbound_orders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(32) COLLATE utf8mb4_bin NOT NULL,
  UNIQUE KEY uq_outbound_code (code),
  household_id BIGINT UNSIGNED NOT NULL,
  source VARCHAR(20) NOT NULL,
  kind VARCHAR(8) NOT NULL,
  status VARCHAR(20) NOT NULL,
  amount_vnd DECIMAL(15,0) NOT NULL,
  recipient_sealed VARBINARY(2048) NOT NULL,
  recipient_version INT UNSIGNED NOT NULL,
  recipient_hash CHAR(64) NOT NULL,
  recipient_last4 VARCHAR(4) NOT NULL,
  request_key VARCHAR(100) COLLATE utf8mb4_bin NOT NULL,
  request_hash CHAR(64) NOT NULL,
  due_at DATETIME(6) NOT NULL,
  claimed_by BIGINT UNSIGNED NULL,
  claimed_at DATETIME(6) NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_outbound_request (household_id,request_key),
  KEY ix_outbound_status (status,due_at,id),
  CONSTRAINT ck_outbound_kind CHECK (source='DEMO' AND kind IN ('REFUND','PAYOUT') AND amount_vnd>0 AND recipient_version>0),
  CONSTRAINT ck_outbound_state CHECK (status IN ('READY','EXECUTING','RECONCILING','BLOCKED','UNKNOWN','MISMATCH','FAILED','CANCELLED','COMPLETED')),
  CONSTRAINT ck_outbound_claim CHECK ((claimed_by IS NULL)=(claimed_at IS NULL)),
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE finance_outbound_lines (
  order_id BIGINT UNSIGNED NOT NULL,
  book_id BIGINT UNSIGNED NOT NULL,
  booking_id BIGINT UNSIGNED NOT NULL,
  reservation_id BIGINT UNSIGNED NOT NULL,
  UNIQUE KEY uq_outbound_reservation (reservation_id),
  settlement_id BIGINT UNSIGNED NULL,
  amount_vnd DECIMAL(15,0) NOT NULL,
  obligations JSON NOT NULL,
  PRIMARY KEY (order_id,book_id),
  KEY ix_outbound_line_booking (booking_id,order_id),
  CONSTRAINT ck_outbound_line_amount CHECK (amount_vnd>0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE finance_outbound_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  actor_id BIGINT UNSIGNED NULL,
  event_type VARCHAR(25) NOT NULL,
  reason VARCHAR(2000) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  KEY ix_outbound_event_order (order_id,id),
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE finance_mock_outbound_transfers (
  order_id BIGINT UNSIGNED NOT NULL,
  reference_code VARCHAR(80) COLLATE utf8mb4_bin NOT NULL,
  UNIQUE KEY uq_mock_outbound_reference (reference_code),
  outcome VARCHAR(12) NOT NULL,
  amount_vnd DECIMAL(15,0) NOT NULL,
  recipient_hash CHAR(64) NOT NULL,
  recorded_by BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT ck_mock_outbound_outcome CHECK ((outcome='TRANSFERRED' AND amount_vnd>0) OR (outcome='FAILED' AND amount_vnd=0)),
  PRIMARY KEY (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE finance_debt_claims (
  claim_id BIGINT UNSIGNED NOT NULL,
  booking_id BIGINT UNSIGNED NOT NULL,
  KEY ix_debt_booking (booking_id,claim_id),
  PRIMARY KEY (claim_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE finance_debt_movements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  book_id BIGINT UNSIGNED NOT NULL,
  reference_code VARCHAR(90) NOT NULL COLLATE utf8mb4_bin,
  kind VARCHAR(12) NOT NULL,
  amount_vnd DECIMAL(15,0) NOT NULL,
  replenished_vnd DECIMAL(15,0) NOT NULL,
  reason VARCHAR(2000) NOT NULL,
  actor_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_debt_movement (book_id,reference_code),
  CONSTRAINT ck_debt_movement CHECK (kind IN ('RESERVE','REPAYMENT','OFFSET') AND amount_vnd>0 AND replenished_vnd BETWEEN 0 AND amount_vnd AND (kind<>'RESERVE' OR replenished_vnd=0)),
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE finance_debt_offset_consents (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id BIGINT UNSIGNED NOT NULL,
  earning_booking_id BIGINT UNSIGNED NOT NULL,
  amount_vnd DECIMAL(15,0) NOT NULL,
  reason VARCHAR(2000) NOT NULL,
  actor_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  used_at DATETIME(6) NULL,
  UNIQUE KEY uq_debt_consent_booking (booking_id,earning_booking_id),
  CONSTRAINT ck_debt_consent CHECK (booking_id<>earning_booking_id AND amount_vnd>0),
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE finance_settlements ADD CONSTRAINT fk_settlement_book FOREIGN KEY (book_id) REFERENCES finance_books(id);
ALTER TABLE finance_settlements ADD CONSTRAINT fk_settlement_booking FOREIGN KEY (booking_id) REFERENCES bookings(id);
ALTER TABLE finance_settlements ADD CONSTRAINT fk_settlement_set FOREIGN KEY (reservation_set_id) REFERENCES reservation_sets(id);
ALTER TABLE finance_settlements ADD CONSTRAINT fk_settlement_actor FOREIGN KEY (created_by) REFERENCES users(id);
ALTER TABLE finance_refund_recipients ADD CONSTRAINT fk_refund_recipient_booking FOREIGN KEY (booking_id) REFERENCES bookings(id);
ALTER TABLE finance_refund_recipients ADD CONSTRAINT fk_refund_recipient_user FOREIGN KEY (user_id) REFERENCES users(id);
ALTER TABLE finance_refund_recipients ADD CONSTRAINT fk_refund_recipient_verifier FOREIGN KEY (verified_by) REFERENCES users(id);
ALTER TABLE finance_outbound_orders ADD CONSTRAINT fk_outbound_household FOREIGN KEY (household_id) REFERENCES households(id);
ALTER TABLE finance_outbound_orders ADD CONSTRAINT fk_outbound_creator FOREIGN KEY (created_by) REFERENCES users(id);
ALTER TABLE finance_outbound_orders ADD CONSTRAINT fk_outbound_claimant FOREIGN KEY (claimed_by) REFERENCES users(id);
ALTER TABLE finance_outbound_lines ADD CONSTRAINT fk_outbound_line_order FOREIGN KEY (order_id) REFERENCES finance_outbound_orders(id);
ALTER TABLE finance_outbound_lines ADD CONSTRAINT fk_outbound_line_booking FOREIGN KEY (booking_id) REFERENCES bookings(id);
ALTER TABLE finance_outbound_lines ADD CONSTRAINT fk_outbound_line_reservation FOREIGN KEY (book_id,reservation_id) REFERENCES finance_reservations(book_id,id);
ALTER TABLE finance_outbound_lines ADD CONSTRAINT fk_outbound_line_settlement FOREIGN KEY (book_id,settlement_id) REFERENCES finance_settlements(book_id,id);
ALTER TABLE finance_outbound_events ADD CONSTRAINT fk_outbound_event_order FOREIGN KEY (order_id) REFERENCES finance_outbound_orders(id);
ALTER TABLE finance_outbound_events ADD CONSTRAINT fk_outbound_event_actor FOREIGN KEY (actor_id) REFERENCES users(id);
ALTER TABLE finance_mock_outbound_transfers ADD CONSTRAINT fk_mock_outbound_order FOREIGN KEY (order_id) REFERENCES finance_outbound_orders(id);
ALTER TABLE finance_mock_outbound_transfers ADD CONSTRAINT fk_mock_outbound_actor FOREIGN KEY (recorded_by) REFERENCES users(id);
ALTER TABLE finance_debt_claims ADD CONSTRAINT fk_debt_claim FOREIGN KEY (claim_id) REFERENCES payment_claims(id);
ALTER TABLE finance_debt_claims ADD CONSTRAINT fk_debt_booking FOREIGN KEY (booking_id) REFERENCES bookings(id);
ALTER TABLE finance_debt_movements ADD CONSTRAINT fk_debt_movement_book FOREIGN KEY (book_id) REFERENCES finance_books(id);
ALTER TABLE finance_debt_movements ADD CONSTRAINT fk_debt_movement_actor FOREIGN KEY (actor_id) REFERENCES users(id);
ALTER TABLE finance_debt_offset_consents ADD CONSTRAINT fk_debt_consent_booking FOREIGN KEY (booking_id) REFERENCES bookings(id);
ALTER TABLE finance_debt_offset_consents ADD CONSTRAINT fk_debt_consent_earning FOREIGN KEY (earning_booking_id) REFERENCES bookings(id);
ALTER TABLE finance_debt_offset_consents ADD CONSTRAINT fk_debt_consent_actor FOREIGN KEY (actor_id) REFERENCES users(id);
