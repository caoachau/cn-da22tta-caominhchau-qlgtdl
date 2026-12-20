ALTER TABLE finance_books
  ADD COLUMN household_id BIGINT UNSIGNED NULL,
  DROP CHECK ck_finance_book_subject,
  ADD CONSTRAINT ck_finance_book_subject CHECK (
    (source IN ('DEMO','SEPAY_SANDBOX','PLATFORM_VERIFIED') AND booking_id IS NOT NULL AND household_id IS NULL AND subject_ref = CONCAT('BOOKING:',booking_id)) OR
    (source IN ('DEMO','SEPAY_SANDBOX','PLATFORM_VERIFIED') AND booking_id IS NULL AND household_id IS NOT NULL AND subject_ref = CONCAT('HOUSEHOLD:',household_id)) OR
    (source IN ('DEMO','SEPAY_SANDBOX','PLATFORM_VERIFIED') AND booking_id IS NULL AND household_id IS NULL AND subject_ref = 'UNMATCHED' AND policy_id IS NULL) OR
    (source IN ('DEMO','PLATFORM_OWN') AND booking_id IS NULL AND household_id IS NULL AND subject_ref = 'PLATFORM' AND policy_id IS NULL)
  );
ALTER TABLE finance_books ADD CONSTRAINT fk_finance_book_household FOREIGN KEY (household_id) REFERENCES households (id);

CREATE TABLE payment_claims (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  source VARCHAR(20) NOT NULL,
  booking_id BIGINT UNSIGNED NULL,
  household_id BIGINT UNSIGNED NOT NULL,
  business_key VARCHAR(90) NOT NULL,
  purpose VARCHAR(24) NOT NULL,
  amount_vnd DECIMAL(15,0) NOT NULL,
  policy_id BIGINT UNSIGNED NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_claim_business (source,business_key),
  UNIQUE KEY uq_claim_source (id,source),
  KEY ix_claim_booking (booking_id,source,id),
  KEY ix_claim_household (household_id,purpose,id),
  CONSTRAINT ck_claim_type CHECK (source IN ('DEMO','SEPAY_SANDBOX','PLATFORM_VERIFIED') AND amount_vnd > 0 AND
    ((purpose IN ('BOOKING_ADVANCE','BOOKING_BALANCE','BOOKING_ADJUSTMENT') AND booking_id IS NOT NULL) OR
    (purpose IN ('HOUSEHOLD_FEE','DEBT_REPAYMENT') AND booking_id IS NULL)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE payment_intents (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  claim_id BIGINT UNSIGNED NOT NULL,
  source VARCHAR(20) NOT NULL,
  reference_code CHAR(27) NOT NULL,
  request_key VARCHAR(100) NOT NULL,
  requested_vnd DECIMAL(15,0) NOT NULL,
  intent_mode VARCHAR(12) NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_new_payment_reference (reference_code),
  UNIQUE KEY uq_claim_attempt (claim_id,request_key),
  UNIQUE KEY uq_new_payment_intent_source (id,source),
  CONSTRAINT ck_new_payment_intent CHECK (requested_vnd > 0 AND intent_mode IN ('STANDARD','FULL'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE payment_receipts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  source VARCHAR(20) NOT NULL,
  provider VARCHAR(20) NOT NULL,
  provider_tx_id VARCHAR(90) COLLATE utf8mb4_bin NOT NULL,
  intent_id BIGINT UNSIGNED NULL,
  book_id BIGINT UNSIGNED NULL,
  event_hash CHAR(64) NOT NULL,
  ingest_key CHAR(36) NOT NULL,
  bank_reference VARCHAR(120) NULL,
  payment_code VARCHAR(27) NULL,
  received_vnd DECIMAL(15,0) NOT NULL,
  applied_vnd DECIMAL(15,0) NOT NULL DEFAULT 0,
  disposition VARCHAR(28) NOT NULL,
  provider_at DATETIME(6) NOT NULL,
  recorded_by BIGINT UNSIGNED NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_provider_transfer (source,provider,provider_tx_id),
  KEY ix_provider_queue (source,disposition,id),
  CONSTRAINT ck_provider_source CHECK (
    (source = 'DEMO' AND provider = 'MOCK') OR
    (source = 'SEPAY_SANDBOX' AND provider = 'SEPAY') OR
    (source = 'PLATFORM_VERIFIED' AND provider = 'SEPAY')),
  CONSTRAINT ck_provider_amount CHECK (received_vnd > 0 AND applied_vnd BETWEEN 0 AND received_vnd),
  CONSTRAINT ck_receipt_disposition CHECK (disposition IN ('RECEIVED','APPLIED','EXCESS','UNMATCHED','INELIGIBLE','LATE'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE payment_claims ADD CONSTRAINT fk_claim_booking FOREIGN KEY (booking_id) REFERENCES bookings (id);
ALTER TABLE payment_claims ADD CONSTRAINT fk_claim_household FOREIGN KEY (household_id) REFERENCES households (id);
ALTER TABLE payment_claims ADD CONSTRAINT fk_claim_policy FOREIGN KEY (policy_id,source) REFERENCES finance_policy_versions (id,source);
ALTER TABLE payment_intents ADD CONSTRAINT fk_new_payment_claim FOREIGN KEY (claim_id,source) REFERENCES payment_claims (id,source);
ALTER TABLE payment_receipts ADD CONSTRAINT fk_receipt_intent FOREIGN KEY (intent_id,source) REFERENCES payment_intents (id,source);
ALTER TABLE payment_receipts ADD CONSTRAINT fk_receipt_book FOREIGN KEY (book_id) REFERENCES finance_books (id);
ALTER TABLE payment_receipts ADD CONSTRAINT fk_receipt_actor FOREIGN KEY (recorded_by) REFERENCES users (id);
