CREATE TABLE offline_booking_links (
  booking_id BIGINT UNSIGNED NOT NULL,
  issued_by BIGINT UNSIGNED NOT NULL,
  code_hash CHAR(64) NULL,
  expires_at DATETIME(6) NOT NULL,
  failed_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  customer_user_id BIGINT UNSIGNED NULL,
  linked_at DATETIME(6) NULL,
  PRIMARY KEY (booking_id),
  KEY ix_offline_links_customer (customer_user_id, booking_id),
  CONSTRAINT ck_offline_link CHECK (failed_attempts <= 5 AND
    ((linked_at IS NULL AND customer_user_id IS NULL) OR
     (linked_at IS NOT NULL AND customer_user_id IS NOT NULL AND code_hash IS NULL)))
) ENGINE=InnoDB;

ALTER TABLE offline_booking_links ADD CONSTRAINT fk_link_booking FOREIGN KEY (booking_id) REFERENCES bookings (id);
ALTER TABLE offline_booking_links ADD CONSTRAINT fk_link_issuer FOREIGN KEY (issued_by) REFERENCES users (id);
ALTER TABLE offline_booking_links ADD CONSTRAINT fk_link_guest FOREIGN KEY (customer_user_id) REFERENCES users (id);
