CREATE TABLE finance_policy_versions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  source VARCHAR(20) NOT NULL,
  effective_at DATETIME(6) NOT NULL,
  advance_percent TINYINT UNSIGNED NOT NULL,
  payment_minutes SMALLINT UNSIGNED NOT NULL,
  monthly_fee_vnd DECIMAL(15,0) NOT NULL,
  transaction_fee_bps SMALLINT UNSIGNED NOT NULL,
  agreement_months TINYINT UNSIGNED NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_finance_policy_effective (source, effective_at),
  UNIQUE KEY uq_finance_policy_source (id, source),
  CONSTRAINT ck_finance_policy_source CHECK (source IN ('DEMO','SEPAY_SANDBOX','PLATFORM_VERIFIED')),
  CONSTRAINT ck_finance_policy_terms CHECK (advance_percent BETWEEN 1 AND 100 AND payment_minutes BETWEEN 1 AND 1440 AND monthly_fee_vnd >= 0 AND transaction_fee_bps <= 10000 AND agreement_months BETWEEN 1 AND 120)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE finance_books (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id BIGINT UNSIGNED NULL,
  source VARCHAR(20) NOT NULL,
  subject_ref VARCHAR(40) NOT NULL,
  policy_id BIGINT UNSIGNED NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_finance_book_subject (source, subject_ref),
  UNIQUE KEY uq_finance_book_booking (booking_id, source),
  CONSTRAINT ck_finance_book_subject CHECK (
    (source IN ('DEMO','SEPAY_SANDBOX','PLATFORM_VERIFIED') AND booking_id IS NOT NULL AND subject_ref = CONCAT('BOOKING:',booking_id)) OR
    (source IN ('DEMO','PLATFORM_OWN') AND booking_id IS NULL AND subject_ref = 'PLATFORM' AND policy_id IS NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE finance_journal (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  book_id BIGINT UNSIGNED NOT NULL,
  event_key VARCHAR(100) COLLATE utf8mb4_bin NOT NULL,
  from_account VARCHAR(24) NOT NULL,
  to_account VARCHAR(24) NOT NULL,
  amount_vnd DECIMAL(15,0) NOT NULL,
  source_reference VARCHAR(100) NOT NULL,
  reason VARCHAR(300) NOT NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_finance_journal_event (book_id, event_key),
  KEY ix_finance_journal_order (book_id, id),
  CONSTRAINT ck_finance_journal_amount CHECK (amount_vnd > 0 AND from_account <> to_account AND CHAR_LENGTH(event_key) > 0 AND CHAR_LENGTH(source_reference) > 0 AND CHAR_LENGTH(reason) > 0),
  CONSTRAINT ck_finance_journal_accounts CHECK (
    from_account IN ('FUNDING_INPUT','DEBT_CONTROL','UNALLOCATED','PENDING_SERVICE','REFUND_DUE','HOUSEHOLD_DUE','DISPUTED','PLATFORM_FEE','DEBT','PLATFORM_FUNDS','REFUND_RESERVED','PAYOUT_RESERVED')
    AND to_account IN ('DEBT_CONTROL','UNALLOCATED','PENDING_SERVICE','REFUND_DUE','HOUSEHOLD_DUE','DISPUTED','PLATFORM_FEE','DEBT','PLATFORM_FUNDS','REFUND_RESERVED','PAYOUT_RESERVED')
    AND (from_account <> 'FUNDING_INPUT' OR to_account IN ('UNALLOCATED','PLATFORM_FUNDS'))
    AND ((from_account NOT IN ('DEBT_CONTROL','DEBT') AND to_account NOT IN ('DEBT_CONTROL','DEBT'))
      OR (from_account = 'DEBT_CONTROL' AND to_account = 'DEBT') OR (from_account = 'DEBT' AND to_account = 'DEBT_CONTROL'))
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE finance_reservations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  book_id BIGINT UNSIGNED NOT NULL,
  kind VARCHAR(10) NOT NULL,
  reservation_code CHAR(28) NOT NULL,
  amount_vnd DECIMAL(15,0) NOT NULL,
  request_key VARCHAR(100) COLLATE utf8mb4_bin NOT NULL,
  request_hash CHAR(64) NOT NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  released_by BIGINT UNSIGNED NULL,
  released_at DATETIME(6) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_finance_reservation_code (reservation_code),
  UNIQUE KEY uq_finance_reservation_request (book_id, request_key),
  KEY ix_finance_reservation_order (book_id, id),
  CONSTRAINT ck_finance_reservation_kind CHECK (kind IN ('REFUND','PAYOUT') AND amount_vnd > 0 AND CHAR_LENGTH(request_key) > 0),
  CONSTRAINT ck_finance_reservation_release CHECK ((released_at IS NULL AND released_by IS NULL) OR (released_at IS NOT NULL AND released_by IS NOT NULL AND released_at >= created_at))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE finance_policy_versions ADD CONSTRAINT fk_finance_policy_actor FOREIGN KEY (created_by) REFERENCES users (id);
ALTER TABLE finance_books ADD CONSTRAINT fk_finance_book_booking FOREIGN KEY (booking_id) REFERENCES bookings (id);
ALTER TABLE finance_books ADD CONSTRAINT fk_finance_book_policy FOREIGN KEY (policy_id, source) REFERENCES finance_policy_versions (id, source);
ALTER TABLE finance_journal ADD CONSTRAINT fk_finance_journal_book FOREIGN KEY (book_id) REFERENCES finance_books (id);
ALTER TABLE finance_journal ADD CONSTRAINT fk_finance_journal_actor FOREIGN KEY (actor_user_id) REFERENCES users (id);
ALTER TABLE finance_reservations ADD CONSTRAINT fk_finance_reservation_book FOREIGN KEY (book_id) REFERENCES finance_books (id);
ALTER TABLE finance_reservations ADD CONSTRAINT fk_finance_reservation_actor FOREIGN KEY (created_by) REFERENCES users (id);
ALTER TABLE finance_reservations ADD CONSTRAINT fk_finance_reservation_release_actor FOREIGN KEY (released_by) REFERENCES users (id);
