CREATE TABLE booking_payment_intents (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id BIGINT UNSIGNED NOT NULL,
  purpose VARCHAR(20) NOT NULL,
  reference_code CHAR(27) NOT NULL,
  required_vnd DECIMAL(15,0) NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_booking_payment_purpose (booking_id, purpose),
  UNIQUE KEY uq_booking_payment_reference (reference_code),
  CONSTRAINT ck_booking_payment_purpose CHECK (purpose IN ('BOOKING_ADVANCE','BOOKING_BALANCE')),
  CONSTRAINT ck_booking_payment_required CHECK (required_vnd > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE booking_demo_payment_transactions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  intent_id BIGINT UNSIGNED NOT NULL,
  request_key VARCHAR(100) NOT NULL,
  recorded_by BIGINT UNSIGNED NOT NULL,
  received_vnd DECIMAL(15,0) NOT NULL,
  applied_vnd DECIMAL(15,0) NOT NULL,
  received_at DATETIME(6) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_demo_payment_request (intent_id, request_key),
  CONSTRAINT ck_demo_payment_amount CHECK (received_vnd > 0 AND applied_vnd >= 0 AND applied_vnd <= received_vnd)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE booking_payment_intents ADD CONSTRAINT fk_booking_payment_booking FOREIGN KEY (booking_id) REFERENCES bookings (id);
ALTER TABLE booking_demo_payment_transactions ADD CONSTRAINT fk_demo_payment_intent FOREIGN KEY (intent_id) REFERENCES booking_payment_intents (id);
ALTER TABLE booking_demo_payment_transactions ADD CONSTRAINT fk_demo_payment_actor FOREIGN KEY (recorded_by) REFERENCES users (id);
