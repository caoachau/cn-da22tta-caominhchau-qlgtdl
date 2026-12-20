-- Private conversations and household operational records.
CREATE TABLE chat_threads (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  household_id BIGINT UNSIGNED NOT NULL,
  customer_user_id BIGINT UNSIGNED NOT NULL,
  context_kind VARCHAR(16) NOT NULL,
  context_id BIGINT UNSIGNED NOT NULL,
  context_title VARCHAR(200) NOT NULL,
  last_message_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
  host_read_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
  customer_read_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_chat_context (household_id, customer_user_id, context_kind, context_id),
  KEY ix_chat_host (household_id, last_message_id),
  KEY ix_chat_customer (customer_user_id, last_message_id),
  CONSTRAINT ck_chat_context CHECK (context_kind IN ('BOOKING','ROOM','SERVICE','HOUSEHOLD','REQUEST'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE chat_messages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  thread_id BIGINT UNSIGNED NOT NULL,
  sender_user_id BIGINT UNSIGNED NOT NULL,
  client_key CHAR(36) NOT NULL,
  payload_hash CHAR(64) NOT NULL,
  body VARCHAR(4000) NULL,
  object_key VARCHAR(80) NULL,
  storage_provider VARCHAR(16) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_chat_message (thread_id, sender_user_id, client_key),
  KEY ix_chat_thread_messages (thread_id, id),
  CONSTRAINT ck_chat_message_payload CHECK ((body IS NOT NULL) + (object_key IS NOT NULL) = 1),
  CONSTRAINT ck_chat_message_image CHECK ((object_key IS NULL) = (storage_provider IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE household_expenses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  household_id BIGINT UNSIGNED NOT NULL,
  recorded_by BIGINT UNSIGNED NOT NULL,
  client_key CHAR(36) NOT NULL,
  amount_vnd DECIMAL(15,0) NOT NULL,
  description VARCHAR(200) NOT NULL,
  occurred_on DATE NOT NULL,
  voided_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_household_expense_key (household_id, client_key),
  KEY ix_household_expenses_day (household_id, occurred_on),
  CONSTRAINT ck_expense_amount CHECK (amount_vnd > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE user_notification_preferences (
  user_id BIGINT UNSIGNED NOT NULL,
  chat_badge TINYINT UNSIGNED NOT NULL DEFAULT 1,
  notification_badge TINYINT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id),
  CONSTRAINT ck_notification_preferences CHECK (chat_badge IN (0,1) AND notification_badge IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE chat_threads ADD CONSTRAINT fk_chat_household FOREIGN KEY (household_id) REFERENCES households (id);
ALTER TABLE chat_threads ADD CONSTRAINT fk_chat_customer FOREIGN KEY (customer_user_id) REFERENCES users (id);
ALTER TABLE chat_messages ADD CONSTRAINT fk_chat_message_thread FOREIGN KEY (thread_id) REFERENCES chat_threads (id);
ALTER TABLE chat_messages ADD CONSTRAINT fk_chat_message_actor FOREIGN KEY (sender_user_id) REFERENCES users (id);
ALTER TABLE household_expenses ADD CONSTRAINT fk_expense_household FOREIGN KEY (household_id) REFERENCES households (id);
ALTER TABLE household_expenses ADD CONSTRAINT fk_expense_actor FOREIGN KEY (recorded_by) REFERENCES users (id);
ALTER TABLE user_notification_preferences ADD CONSTRAINT fk_notification_preferences_user FOREIGN KEY (user_id) REFERENCES users (id);
