CREATE TABLE sepay_poll_state (
  account_id CHAR(36) COLLATE utf8mb4_bin NOT NULL,
  cursor_id CHAR(36) COLLATE utf8mb4_bin NULL,
  last_success_at DATETIME(6) NULL,
  last_overlap_at DATETIME(6) NULL,
  next_request_at DATETIME(6) NULL,
  PRIMARY KEY (account_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE sepay_poll_exceptions (
  account_id CHAR(36) COLLATE utf8mb4_bin NOT NULL,
  fingerprint CHAR(64) COLLATE utf8mb4_bin NOT NULL,
  transaction_id CHAR(36) COLLATE utf8mb4_bin NULL,
  reason VARCHAR(40) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (account_id, fingerprint)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE slot_booking_preferences (
  slot_id BIGINT UNSIGNED NOT NULL,
  instant_booking BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (slot_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE service_booking_preferences (
  service_id BIGINT UNSIGNED NOT NULL,
  instant_booking BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (service_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE slot_booking_preferences ADD CONSTRAINT fk_slot_booking_preferences FOREIGN KEY (slot_id) REFERENCES service_slots(id);
ALTER TABLE service_booking_preferences ADD CONSTRAINT fk_service_booking_preferences FOREIGN KEY (service_id) REFERENCES services(id);
