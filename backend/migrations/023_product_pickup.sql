-- Product purchases share orders, reservations and payment claims, without a service interval.
ALTER TABLE bookings
  DROP CHECK ck_bookings_3,
  ADD COLUMN order_kind VARCHAR(12) NOT NULL DEFAULT 'SERVICE',
  MODIFY COLUMN first_starts_at DATETIME(6) NULL,
  MODIFY COLUMN last_ends_at DATETIME(6) NULL,
  ADD CONSTRAINT ck_bookings_order_interval CHECK (
    (order_kind='SERVICE' AND first_starts_at IS NOT NULL AND last_ends_at IS NOT NULL AND last_ends_at>first_starts_at)
    OR (order_kind='PRODUCT' AND first_starts_at IS NULL AND last_ends_at IS NULL AND source='ONLINE')
  );

ALTER TABLE reservation_sets
  DROP CHECK ck_sets_active_snapshot,
  ADD COLUMN reservation_kind VARCHAR(12) NOT NULL DEFAULT 'SERVICE',
  ADD CONSTRAINT ck_sets_kind CHECK (reservation_kind IN ('SERVICE','PRODUCT')
    AND (reservation_kind='SERVICE' OR (first_starts_at IS NULL AND last_ends_at IS NULL))),
  ADD CONSTRAINT ck_sets_active_snapshot CHECK (
    status NOT IN ('HELD','COMMITTED') OR (total_vnd IS NOT NULL AND terms_snapshot IS NOT NULL
      AND (reservation_kind='PRODUCT' OR (first_starts_at IS NOT NULL AND last_ends_at IS NOT NULL)))
  );

CREATE TABLE product_inventory (
  product_id BIGINT UNSIGNED NOT NULL,
  household_id BIGINT UNSIGNED NOT NULL,
  unit_code VARCHAR(12) NOT NULL,
  physical_minor BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (product_id),
  KEY ix_inventory_product_household (product_id,household_id),
  CONSTRAINT ck_inventory_unit CHECK (unit_code IN ('KG','GRAM','LITRE','BOTTLE','BOX','PACK','FRUIT','PIECE','OTHER'))
) ENGINE=InnoDB;

ALTER TABLE product_inventory ADD CONSTRAINT fk_inventory_product FOREIGN KEY (product_id,household_id) REFERENCES local_products (id,household_id);

CREATE TABLE booking_product_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reservation_set_id BIGINT UNSIGNED NOT NULL,
  household_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  unit_code VARCHAR(12) NOT NULL,
  quantity_minor BIGINT UNSIGNED NOT NULL,
  unit_price_vnd BIGINT UNSIGNED NOT NULL,
  total_vnd BIGINT UNSIGNED NOT NULL,
  snapshot JSON NOT NULL,
  picked_up_at DATETIME(6) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_booking_product_set (reservation_set_id,product_id),
  KEY ix_booking_product_inventory (product_id,household_id),
  KEY ix_booking_product_reservation (reservation_set_id,household_id),
  CONSTRAINT ck_booking_product_quantity CHECK (quantity_minor>0 AND unit_price_vnd>0 AND total_vnd>0)
) ENGINE=InnoDB;

ALTER TABLE booking_product_items ADD CONSTRAINT fk_booking_product FOREIGN KEY (product_id,household_id) REFERENCES local_products (id,household_id);
ALTER TABLE booking_product_items ADD CONSTRAINT fk_booking_product_set FOREIGN KEY (reservation_set_id,household_id) REFERENCES reservation_sets (id,household_id);
