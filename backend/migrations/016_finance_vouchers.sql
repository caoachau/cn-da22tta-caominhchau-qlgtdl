ALTER TABLE finance_journal DROP CHECK ck_finance_journal_accounts,
  ADD CONSTRAINT ck_finance_journal_accounts CHECK (
    from_account IN ('FUNDING_INPUT','DEBT_CONTROL','UNALLOCATED','PENDING_SERVICE','REFUND_DUE','HOUSEHOLD_DUE','DISPUTED','PLATFORM_FEE','DEBT','PLATFORM_FUNDS','REFUND_RESERVED','PAYOUT_RESERVED','TREASURY_INPUT','PROMOTION_RESERVED','VOUCHER_CREDIT')
    AND to_account IN ('DEBT_CONTROL','UNALLOCATED','PENDING_SERVICE','REFUND_DUE','HOUSEHOLD_DUE','DISPUTED','PLATFORM_FEE','DEBT','PLATFORM_FUNDS','REFUND_RESERVED','PAYOUT_RESERVED','REFUND_SENT','PAYOUT_SENT','TREASURY_OUT','PROMOTION_RESERVED','VOUCHER_CREDIT')
    AND (from_account <> 'FUNDING_INPUT' OR to_account IN ('UNALLOCATED','PLATFORM_FUNDS'))
    AND (from_account <> 'TREASURY_INPUT' OR to_account IN ('REFUND_DUE','PLATFORM_FUNDS','VOUCHER_CREDIT'))
    AND (to_account <> 'TREASURY_OUT' OR from_account IN ('PLATFORM_FUNDS','UNALLOCATED','HOUSEHOLD_DUE','PROMOTION_RESERVED'))
    AND (to_account <> 'PROMOTION_RESERVED' OR from_account='PLATFORM_FUNDS')
    AND (from_account <> 'PROMOTION_RESERVED' OR to_account IN ('PLATFORM_FUNDS','TREASURY_OUT'))
    AND (to_account <> 'VOUCHER_CREDIT' OR from_account='TREASURY_INPUT')
    AND (from_account <> 'VOUCHER_CREDIT' OR to_account IN ('PLATFORM_FEE','HOUSEHOLD_DUE'))
    AND (to_account <> 'REFUND_SENT' OR from_account = 'REFUND_RESERVED')
    AND (to_account <> 'PAYOUT_SENT' OR from_account = 'PAYOUT_RESERVED')
    AND ((from_account NOT IN ('DEBT_CONTROL','DEBT') AND to_account NOT IN ('DEBT_CONTROL','DEBT'))
      OR (from_account = 'DEBT_CONTROL' AND to_account = 'DEBT') OR (from_account = 'DEBT' AND to_account = 'DEBT_CONTROL'))
  );

CREATE TABLE finance_vouchers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(32) COLLATE utf8mb4_bin NOT NULL,
  household_id BIGINT UNSIGNED NOT NULL,
  sponsor VARCHAR(12) NOT NULL,
  kind VARCHAR(8) NOT NULL,
  value_vnd DECIMAL(15,0) NOT NULL,
  max_discount_vnd DECIMAL(15,0) NOT NULL,
  minimum_vnd DECIMAL(15,0) NOT NULL,
  budget_vnd DECIMAL(15,0) NOT NULL,
  use_limit INT UNSIGNED NOT NULL,
  starts_at DATETIME(6) NOT NULL,
  ends_at DATETIME(6) NOT NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_finance_voucher_code (household_id,code),
  CONSTRAINT ck_finance_voucher_config CHECK (sponsor IN ('HOUSEHOLD','PLATFORM') AND kind IN ('FIXED','PERCENT') AND value_vnd>0
    AND (kind<>'PERCENT' OR value_vnd<=100) AND max_discount_vnd>0 AND minimum_vnd>0 AND budget_vnd>0 AND use_limit>0 AND ends_at>starts_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE finance_voucher_uses (
  booking_id BIGINT UNSIGNED NOT NULL,
  voucher_id BIGINT UNSIGNED NOT NULL,
  reserved_vnd DECIMAL(15,0) NOT NULL,
  spent_vnd DECIMAL(15,0) NOT NULL DEFAULT 0,
  state VARCHAR(12) NOT NULL DEFAULT 'HELD',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (booking_id),
  KEY ix_finance_voucher_allowed (voucher_id,state,booking_id),
  CONSTRAINT ck_finance_voucher_use CHECK (reserved_vnd>0 AND spent_vnd BETWEEN 0 AND reserved_vnd
    AND state IN ('HELD','USED','RELEASED') AND (state='USED' OR spent_vnd=0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE finance_vouchers ADD CONSTRAINT fk_finance_voucher_household FOREIGN KEY (household_id) REFERENCES households(id);
ALTER TABLE finance_vouchers ADD CONSTRAINT fk_finance_voucher_creator FOREIGN KEY (created_by) REFERENCES users(id);
ALTER TABLE finance_voucher_uses ADD CONSTRAINT fk_finance_voucher_use_booking FOREIGN KEY (booking_id) REFERENCES bookings(id);
ALTER TABLE finance_voucher_uses ADD CONSTRAINT fk_finance_voucher_use_program FOREIGN KEY (voucher_id) REFERENCES finance_vouchers(id);
