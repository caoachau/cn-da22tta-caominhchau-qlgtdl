CREATE TABLE booking_adjustments (
  claim_id BIGINT UNSIGNED NOT NULL,
  booking_id BIGINT UNSIGNED NOT NULL,
  proposal_id BIGINT UNSIGNED NOT NULL,
  old_set_id BIGINT UNSIGNED NOT NULL,
  new_set_id BIGINT UNSIGNED NOT NULL,
  accepted_by BIGINT UNSIGNED NOT NULL,
  accepted_at DATETIME(6) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'WAITING_PAYMENT',
  resolved_at DATETIME(6) NULL,
  PRIMARY KEY (claim_id),
  UNIQUE KEY uq_adjustment_proposal (proposal_id),
  KEY ix_adjustment_booking (booking_id,status,claim_id),
  CONSTRAINT ck_booking_adjustment_state CHECK (status IN ('WAITING_PAYMENT','APPLIED','ABANDONED') AND
    (resolved_at IS NULL)=(status='WAITING_PAYMENT') AND old_set_id<>new_set_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE booking_adjustments ADD CONSTRAINT fk_adjustment_claim FOREIGN KEY (claim_id) REFERENCES payment_claims (id);
ALTER TABLE booking_adjustments ADD CONSTRAINT fk_adjustment_booking FOREIGN KEY (booking_id) REFERENCES bookings (id);
ALTER TABLE booking_adjustments ADD CONSTRAINT fk_adjustment_proposal FOREIGN KEY (proposal_id) REFERENCES booking_proposals (id);
ALTER TABLE booking_adjustments ADD CONSTRAINT fk_adjustment_old_set FOREIGN KEY (old_set_id) REFERENCES reservation_sets (id);
ALTER TABLE booking_adjustments ADD CONSTRAINT fk_adjustment_new_set FOREIGN KEY (new_set_id) REFERENCES reservation_sets (id);
ALTER TABLE booking_adjustments ADD CONSTRAINT fk_adjustment_actor FOREIGN KEY (accepted_by) REFERENCES users (id);
