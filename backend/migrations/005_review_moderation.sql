-- All existing and new reviews require an explicit administrator decision.
-- Original comments, ratings and legacy hiding evidence are preserved.
ALTER TABLE reviews
  ADD COLUMN moderation_status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
  ADD COLUMN moderation_reason VARCHAR(2000) NULL,
  ADD COLUMN moderated_by BIGINT UNSIGNED NULL,
  ADD COLUMN moderated_at DATETIME(6) NULL,
  ADD COLUMN moderation_version INT UNSIGNED NOT NULL DEFAULT 1,
  ADD COLUMN reply_text VARCHAR(4000) NULL,
  ADD COLUMN replied_by BIGINT UNSIGNED NULL,
  ADD COLUMN replied_at DATETIME(6) NULL,
  ADD COLUMN reply_status VARCHAR(16) NULL,
  ADD COLUMN reply_moderation_reason VARCHAR(2000) NULL,
  ADD COLUMN reply_moderated_by BIGINT UNSIGNED NULL,
  ADD COLUMN reply_moderated_at DATETIME(6) NULL,
  ADD KEY ix_reviews_moderation (moderation_status, id),
  ADD KEY ix_reviews_reply_moderation (reply_status, id),
  ADD CONSTRAINT ck_reviews_moderation CHECK (moderation_status IN ('PENDING','APPROVED','REJECTED','HIDDEN')),
  ADD CONSTRAINT ck_reviews_reply CHECK ((reply_text IS NULL AND reply_status IS NULL AND replied_by IS NULL AND replied_at IS NULL) OR (reply_text IS NOT NULL AND CHAR_LENGTH(TRIM(reply_text)) > 0 AND reply_status IN ('PENDING','APPROVED','REJECTED','HIDDEN') AND replied_by IS NOT NULL AND replied_at IS NOT NULL));
ALTER TABLE reviews ADD CONSTRAINT fk_reviews_moderator FOREIGN KEY (moderated_by) REFERENCES users (id);
ALTER TABLE reviews ADD CONSTRAINT fk_reviews_reply_author FOREIGN KEY (replied_by) REFERENCES users (id);
ALTER TABLE reviews ADD CONSTRAINT fk_reviews_reply_moderator FOREIGN KEY (reply_moderated_by) REFERENCES users (id);
