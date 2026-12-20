CREATE TABLE customer_home_banners (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(100) NOT NULL,
  body VARCHAR(220) NOT NULL,
  image_url VARCHAR(2048) NOT NULL,
  target VARCHAR(16) NOT NULL,
  display_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  starts_at DATETIME(6) NULL,
  ends_at DATETIME(6) NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  KEY ix_home_banners_active (is_active, display_order, id),
  CONSTRAINT ck_home_banner_window CHECK (starts_at IS NULL OR ends_at IS NULL OR starts_at < ends_at),
  CONSTRAINT ck_home_banner_target CHECK (target IN ('all','rooms','services','meals','products','households','places'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
