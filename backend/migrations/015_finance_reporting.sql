CREATE TABLE finance_platform_expenses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  source VARCHAR(20) NOT NULL,
  category VARCHAR(24) NOT NULL,
  amount_vnd DECIMAL(15,0) NOT NULL,
  incurred_at DATETIME(6) NOT NULL,
  description VARCHAR(300) NOT NULL,
  evidence VARCHAR(2000) NOT NULL,
  actor_id BIGINT UNSIGNED NOT NULL,
  request_key VARCHAR(100) COLLATE utf8mb4_bin NOT NULL,
  request_hash CHAR(64) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_platform_expense_request (source,request_key),
  KEY ix_platform_expense_period (source,incurred_at,id),
  CONSTRAINT ck_platform_expense CHECK (source IN ('DEMO','SEPAY_SANDBOX') AND amount_vnd>0
    AND category IN ('INFRASTRUCTURE','SERVERS','STORAGE','MARKETING','PROMOTION','SUPPORT','PAYMENT','OTHER'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE finance_platform_expense_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  expense_id BIGINT UNSIGNED NOT NULL,
  kind VARCHAR(12) NOT NULL,
  reason VARCHAR(2000) NOT NULL,
  actor_id BIGINT UNSIGNED NOT NULL,
  occurred_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_platform_expense_event (expense_id,kind),
  CONSTRAINT ck_platform_expense_event CHECK (kind IN ('PAID','VOID'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE finance_platform_expenses ADD CONSTRAINT fk_platform_expense_actor FOREIGN KEY (actor_id) REFERENCES users(id);
ALTER TABLE finance_platform_expense_events ADD CONSTRAINT fk_platform_expense_event_parent FOREIGN KEY (expense_id) REFERENCES finance_platform_expenses(id);
ALTER TABLE finance_platform_expense_events ADD CONSTRAINT fk_platform_expense_event_actor FOREIGN KEY (actor_id) REFERENCES users(id);
