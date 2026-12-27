ALTER TABLE finance_outbound_orders DROP CHECK ck_outbound_kind,
  ADD CONSTRAINT ck_outbound_kind CHECK (
    source IN ('DEMO','PLATFORM_VERIFIED') AND kind IN ('REFUND','PAYOUT')
    AND amount_vnd>0 AND recipient_version>0
  );

CREATE TABLE finance_verified_outbound_transfers (
  order_id BIGINT UNSIGNED NOT NULL,
  provider_tx_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  account_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  bank_reference VARCHAR(120) NULL,
  amount_vnd DECIMAL(15,0) NOT NULL,
  provider_at DATETIME(6) NOT NULL,
  content VARCHAR(4000) NOT NULL,
  evidence_hash CHAR(64) NOT NULL,
  recipient_hash CHAR(64) NOT NULL,
  recipient_confirmed_by BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (order_id),
  UNIQUE KEY uq_verified_outbound_transaction (account_id,provider_tx_id),
  CONSTRAINT ck_verified_outbound_amount CHECK (amount_vnd>0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE finance_verified_outbound_transfers ADD CONSTRAINT fk_verified_outbound_order FOREIGN KEY (order_id) REFERENCES finance_outbound_orders(id);
ALTER TABLE finance_verified_outbound_transfers ADD CONSTRAINT fk_verified_outbound_actor FOREIGN KEY (recipient_confirmed_by) REFERENCES users(id);
