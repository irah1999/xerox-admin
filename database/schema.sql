-- =====================================================================
-- Xerox Admin & Job Announcements Portal : MySQL 8 schema
-- Database : sample-admin     User : root @ localhost
--
-- Run:   mysql -u root -p < database/schema.sql
-- (DB-ah create pannum; re-run safe — tables DROP aagum, so dev only!)
-- =====================================================================

CREATE DATABASE IF NOT EXISTS `sample-admin`
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `sample-admin`;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS audit_logs, announcements, media, ticket_payments, tickets,
                     login_attempts, refresh_tokens, settings, admins;
SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------------
-- 1. admins  (single admin account; no signup)
-- ---------------------------------------------------------------------
CREATE TABLE admins (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username        VARCHAR(100)    NOT NULL,
  name            VARCHAR(100)    NOT NULL,
  password_hash   VARCHAR(255)    NOT NULL,            -- Argon2id
  is_active       TINYINT(1)      NOT NULL DEFAULT 1,
  last_login_at   DATETIME        NULL,
  last_login_ip   VARBINARY(16)   NULL,
  failed_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  locked_until    DATETIME        NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_admins_username (username)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 2. refresh_tokens
-- ---------------------------------------------------------------------
CREATE TABLE refresh_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_id    BIGINT UNSIGNED NOT NULL,
  family_id   CHAR(32)        NOT NULL,                -- rotation family (reuse detection)
  token_hash  CHAR(64)        NOT NULL,                -- SHA-256
  user_agent  VARCHAR(255)    NULL,
  ip          VARCHAR(45)     NULL,
  expires_at  DATETIME        NOT NULL,
  revoked_at  DATETIME        NULL,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_rt_hash (token_hash),
  KEY idx_rt_admin (admin_id),
  KEY idx_rt_family (family_id),
  KEY idx_rt_expires (expires_at),
  CONSTRAINT fk_rt_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 3. login_attempts (audit / throttle)
-- ---------------------------------------------------------------------
CREATE TABLE login_attempts (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username    VARCHAR(100)    NOT NULL,
  ip          VARCHAR(45)     NOT NULL,
  success     TINYINT(1)      NOT NULL DEFAULT 0,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_la_ip (ip, created_at),
  KEY idx_la_user (username, created_at)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 4. media (uploaded images)
-- ---------------------------------------------------------------------
CREATE TABLE media (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  disk_path     VARCHAR(255)    NOT NULL,              -- relative to public/uploads
  original_name VARCHAR(255)    NULL,
  mime          VARCHAR(100)    NOT NULL,
  size_bytes    INT UNSIGNED    NOT NULL,
  width         SMALLINT UNSIGNED NULL,
  height        SMALLINT UNSIGNED NULL,
  thumb_path    VARCHAR(255)    NULL,                  -- 400px
  large_path    VARCHAR(255)    NULL,                  -- 1200px (slider)
  webp_path     VARCHAR(255)    NULL,
  created_by    BIGINT UNSIGNED NOT NULL,
  created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_media_created_by (created_by),
  CONSTRAINT fk_media_admin FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 5. tickets
-- ---------------------------------------------------------------------
CREATE TABLE tickets (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  ticket_code     VARCHAR(20)     NULL,                -- unique public ID, e.g. TKT-000123 (set right after insert)
  name            VARCHAR(25)     NOT NULL,
  mobile_no       CHAR(10)        NOT NULL,
  application_no  VARCHAR(52)     NOT NULL,
  total_amount    DECIMAL(10,2)   NOT NULL,
  advance_amount  DECIMAL(10,2)   NOT NULL DEFAULT 0,
  balance_amount  DECIMAL(10,2)   NOT NULL DEFAULT 0,
  address         VARCHAR(250)    NULL,
  ticket_date     DATE            NOT NULL,
  status          VARCHAR(10)     NOT NULL DEFAULT 'open',   -- open | paid (paid = locked)
  closed_at       DATETIME        NULL,                -- when fully paid
  created_by      BIGINT UNSIGNED NOT NULL,
  updated_by      BIGINT UNSIGNED NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at      DATETIME        NULL,                -- soft delete
  -- Application No unique among NON-deleted rows (deleted number can be reused)
  app_no_active   VARCHAR(52) GENERATED ALWAYS AS (IF(deleted_at IS NULL, application_no, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tickets_code (ticket_code),
  UNIQUE KEY uq_tickets_application_no (app_no_active),
  KEY idx_tickets_date (ticket_date, deleted_at),
  KEY idx_tickets_mobile (mobile_no),
  KEY idx_tickets_name (name),
  KEY idx_tickets_created_by (created_by),
  KEY idx_tickets_balance (balance_amount),
  KEY idx_tickets_status (status, deleted_at, ticket_date),
  CONSTRAINT chk_tickets_total   CHECK (total_amount   >= 0 AND total_amount   <= 100000),
  CONSTRAINT chk_tickets_advance CHECK (advance_amount >= 0 AND advance_amount <= 100000),
  CONSTRAINT chk_tickets_balance CHECK (balance_amount >= 0 AND balance_amount <= 100000),
  CONSTRAINT chk_tickets_adv_le_total CHECK (advance_amount <= total_amount),
  CONSTRAINT chk_tickets_balance_calc CHECK (balance_amount = total_amount - advance_amount),
  CONSTRAINT chk_tickets_status CHECK ((status = 'paid' AND balance_amount = 0) OR (status = 'open' AND balance_amount > 0)),
  CONSTRAINT fk_tickets_created FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE RESTRICT,
  CONSTRAINT fk_tickets_updated FOREIGN KEY (updated_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 5b. ticket_payments (child of tickets: advance + every instalment)
--     tickets.advance_amount = SUM(ticket_payments.amount)  (kept in sync by the API, in one transaction)
-- ---------------------------------------------------------------------
CREATE TABLE ticket_payments (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  ticket_id   BIGINT UNSIGNED NOT NULL,
  amount      DECIMAL(10,2)   NOT NULL,
  paid_on     DATE            NOT NULL,
  method      VARCHAR(10)     NOT NULL DEFAULT 'cash',   -- cash | upi | other
  note        VARCHAR(100)    NULL,
  created_by  BIGINT UNSIGNED NOT NULL,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_tp_ticket (ticket_id, paid_on, id),          -- history + SUM per ticket
  KEY idx_tp_paid_on (paid_on),                         -- daily collection reports
  KEY idx_tp_created_by (created_by),
  CONSTRAINT chk_tp_amount CHECK (amount > 0 AND amount <= 100000),
  CONSTRAINT chk_tp_method CHECK (method IN ('cash', 'upi', 'other')),
  CONSTRAINT fk_tp_ticket  FOREIGN KEY (ticket_id)  REFERENCES tickets(id) ON DELETE RESTRICT,
  CONSTRAINT fk_tp_created FOREIGN KEY (created_by) REFERENCES admins(id)  ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 6. announcements
-- ---------------------------------------------------------------------
CREATE TABLE announcements (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug          VARCHAR(120)    NOT NULL,
  title         VARCHAR(25)     NOT NULL,
  description   VARCHAR(500)    NULL,
  media_id      BIGINT UNSIGNED NOT NULL,
  is_published  TINYINT(1)      NOT NULL DEFAULT 1,
  published_at  DATETIME        NOT NULL,
  created_by    BIGINT UNSIGNED NOT NULL,
  updated_by    BIGINT UNSIGNED NULL,
  created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at    DATETIME        NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ann_slug (slug),
  KEY idx_ann_feed (is_published, deleted_at, published_at, id),   -- keyset pagination
  KEY idx_ann_media (media_id),
  KEY idx_ann_created_by (created_by),
  CONSTRAINT fk_ann_media   FOREIGN KEY (media_id)   REFERENCES media(id)  ON DELETE RESTRICT,
  CONSTRAINT fk_ann_created FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE RESTRICT,
  CONSTRAINT fk_ann_updated FOREIGN KEY (updated_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 7. audit_logs
-- ---------------------------------------------------------------------
CREATE TABLE audit_logs (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_id    BIGINT UNSIGNED NULL,
  action      VARCHAR(30)     NOT NULL,                -- create/update/delete/login/export
  entity      VARCHAR(50)     NOT NULL,
  entity_id   BIGINT UNSIGNED NULL,
  old_values  JSON            NULL,
  new_values  JSON            NULL,
  ip          VARCHAR(45)     NULL,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_entity (entity, entity_id),
  KEY idx_audit_admin (admin_id, created_at),
  CONSTRAINT fk_audit_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 8. settings (key / value)
-- ---------------------------------------------------------------------
CREATE TABLE settings (
  setting_key   VARCHAR(100) NOT NULL,
  setting_value TEXT         NULL,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (setting_key)
) ENGINE=InnoDB;

-- =====================================================================
-- SEED DATA
-- =====================================================================

-- Default admin  ->  username: hari@gmail.com   password: hari@123  (Argon2id)
-- TEMPORARY: Settings page la poi first login-la maathidunga!
INSERT INTO admins (username, name, password_hash) VALUES
('hari@gmail.com', 'Hari',
 '$argon2id$v=19$m=65536,t=4,p=1$WktLUXh4dlhnem81YmRnaw$MRGWKA1AR/wtxlHRlTGn2w3udz70/eSbe3x12z8O9Aw');

INSERT INTO settings (setting_key, setting_value) VALUES
('whatsapp_number',           '9876543210'),
('shop_name',                 'Xerox & Online Service'),
('whatsapp_message_template', 'Vanakkam 🙏 I want to apply for: {title}. Link: {link}'),
('cache_version',             '1');
