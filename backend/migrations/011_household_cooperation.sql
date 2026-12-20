CREATE TABLE cooperation_profiles (
  household_id BIGINT UNSIGNED NOT NULL,
  operation_status VARCHAR(12) NOT NULL DEFAULT 'NORMAL',
  payout_bank VARCHAR(60) NULL,
  payout_last4 CHAR(4) NULL,
  payout_cipher VARCHAR(512) NULL,
  payout_version INT UNSIGNED NOT NULL DEFAULT 0,
  payout_verified_by BIGINT UNSIGNED NULL,
  payout_verified_at DATETIME(6) NULL,
  PRIMARY KEY (household_id),
  CONSTRAINT ck_cooperation_state CHECK (operation_status IN ('NORMAL','PAUSED','SUSPENDED','TERMINATED')),
  CONSTRAINT ck_cooperation_payout CHECK (
    (payout_verified_by IS NULL AND payout_verified_at IS NULL) OR
    (payout_verified_by IS NOT NULL AND payout_verified_at IS NOT NULL AND payout_cipher IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE cooperation_terms (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  source VARCHAR(20) NOT NULL,
  effective_at DATETIME(6) NOT NULL,
  body TEXT NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cooperation_terms_version (source,effective_at),
  CONSTRAINT ck_cooperation_terms CHECK (source IN ('DEMO','SEPAY_SANDBOX','PLATFORM_VERIFIED') AND CHAR_LENGTH(body)>0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE cooperation_agreements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  household_id BIGINT UNSIGNED NOT NULL,
  terms_id BIGINT UNSIGNED NOT NULL,
  policy_id BIGINT UNSIGNED NOT NULL,
  accepted_by BIGINT UNSIGNED NOT NULL,
  accepted_at DATETIME(6) NOT NULL,
  ends_at DATETIME(6) NOT NULL,
  body_snapshot TEXT NOT NULL,
  PRIMARY KEY (id),
  KEY ix_cooperation_household (household_id,id),
  CONSTRAINT ck_cooperation_term_dates CHECK (ends_at > accepted_at AND CHAR_LENGTH(body_snapshot)>0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE cooperation_invoices (
  claim_id BIGINT UNSIGNED NOT NULL,
  household_id BIGINT UNSIGNED NOT NULL,
  agreement_id BIGINT UNSIGNED NOT NULL,
  term_months TINYINT UNSIGNED NOT NULL,
  monthly_fee_vnd DECIMAL(15,0) NOT NULL,
  paid_at DATETIME(6) NULL,
  PRIMARY KEY (claim_id),
  KEY ix_cooperation_invoice_household (household_id,claim_id),
  CONSTRAINT ck_cooperation_invoice CHECK (term_months IN (1,3,6,12) AND monthly_fee_vnd>0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE cooperation_fee_months (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  household_id BIGINT UNSIGNED NOT NULL,
  claim_id BIGINT UNSIGNED NOT NULL,
  month_no TINYINT UNSIGNED NOT NULL,
  amount_vnd DECIMAL(15,0) NOT NULL,
  anchor_day TINYINT UNSIGNED NOT NULL,
  starts_at DATETIME(6) NOT NULL,
  ends_at DATETIME(6) NOT NULL,
  recognized_at DATETIME(6) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cooperation_month (claim_id,month_no),
  UNIQUE KEY uq_cooperation_period (household_id,starts_at),
  KEY ix_cooperation_revenue_replay (recognized_at,ends_at,id),
  CONSTRAINT ck_cooperation_month CHECK (month_no BETWEEN 1 AND 12 AND anchor_day BETWEEN 1 AND 31 AND amount_vnd>0 AND ends_at>starts_at AND
    (recognized_at IS NULL OR recognized_at>=ends_at))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE cooperation_profiles ADD CONSTRAINT fk_cooperation_profile_household FOREIGN KEY (household_id) REFERENCES households (id);
ALTER TABLE cooperation_profiles ADD CONSTRAINT fk_cooperation_payout_admin FOREIGN KEY (payout_verified_by) REFERENCES users (id);
ALTER TABLE cooperation_terms ADD CONSTRAINT fk_cooperation_terms_admin FOREIGN KEY (created_by) REFERENCES users (id);
ALTER TABLE cooperation_agreements ADD CONSTRAINT fk_cooperation_agreement_household FOREIGN KEY (household_id) REFERENCES households (id);
ALTER TABLE cooperation_agreements ADD CONSTRAINT fk_cooperation_agreement_terms FOREIGN KEY (terms_id) REFERENCES cooperation_terms (id);
ALTER TABLE cooperation_agreements ADD CONSTRAINT fk_cooperation_agreement_policy FOREIGN KEY (policy_id) REFERENCES finance_policy_versions (id);
ALTER TABLE cooperation_agreements ADD CONSTRAINT fk_cooperation_agreement_actor FOREIGN KEY (accepted_by) REFERENCES users (id);
ALTER TABLE cooperation_invoices ADD CONSTRAINT fk_cooperation_invoice_claim FOREIGN KEY (claim_id) REFERENCES payment_claims (id);
ALTER TABLE cooperation_invoices ADD CONSTRAINT fk_cooperation_invoice_household FOREIGN KEY (household_id) REFERENCES households (id);
ALTER TABLE cooperation_invoices ADD CONSTRAINT fk_cooperation_invoice_agreement FOREIGN KEY (agreement_id) REFERENCES cooperation_agreements (id);
ALTER TABLE cooperation_fee_months ADD CONSTRAINT fk_cooperation_month_claim FOREIGN KEY (claim_id) REFERENCES cooperation_invoices (claim_id);
ALTER TABLE cooperation_fee_months ADD CONSTRAINT fk_cooperation_month_household FOREIGN KEY (household_id) REFERENCES households (id);
