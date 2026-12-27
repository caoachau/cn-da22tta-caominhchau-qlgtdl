CREATE TABLE sepay_webhook_inbox (
  account_id CHAR(36) COLLATE utf8mb4_bin NOT NULL,
  webhook_id VARCHAR(90) COLLATE utf8mb4_bin NOT NULL,
  bank_reference VARCHAR(120) COLLATE utf8mb4_bin NULL,
  amount_vnd DECIMAL(15,0) NOT NULL,
  provider_at DATETIME(6) NOT NULL,
  payment_code VARCHAR(27) NULL,
  event_hash CHAR(64) COLLATE utf8mb4_bin NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  next_attempt_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  processed_at DATETIME(6) NULL,
  verified_transaction_id CHAR(36) COLLATE utf8mb4_bin NULL,
  last_error VARCHAR(40) NULL,
  PRIMARY KEY (account_id, webhook_id),
  KEY ix_sepay_webhook_due (account_id,status,next_attempt_at),
  CONSTRAINT ck_sepay_webhook_status CHECK (status IN ('PENDING','VERIFIED','REVIEW') AND amount_vnd>0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
