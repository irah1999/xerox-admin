-- =====================================================================
-- Migration 001: ticket_code (unique ID) + status + ticket_payments (history)
-- Run ONLY on a database created from the OLD schema.sql (keeps your data):
--   mysql -u root -p sample-admin < database/migrations/001_ticket_payments.sql
-- (Fresh installs: just run schema.sql, it already contains all of this.)
-- =====================================================================
USE `sample-admin`;

-- 1. new columns
ALTER TABLE tickets
  ADD COLUMN ticket_code VARCHAR(20) NULL AFTER id,
  ADD COLUMN status      VARCHAR(10) NOT NULL DEFAULT 'open' AFTER ticket_date,
  ADD COLUMN closed_at   DATETIME NULL AFTER status;

-- 2. backfill unique ticket code + status
UPDATE tickets SET ticket_code = CONCAT('TKT-', LPAD(id, 6, '0'));
UPDATE tickets SET status = 'paid', closed_at = COALESCE(updated_at, created_at) WHERE balance_amount = 0;

-- 3. constraints + indexes
ALTER TABLE tickets
  ADD UNIQUE KEY uq_tickets_code (ticket_code),
  ADD KEY idx_tickets_status (status, deleted_at, ticket_date),
  ADD CONSTRAINT chk_tickets_status CHECK ((status = 'paid' AND balance_amount = 0) OR (status = 'open' AND balance_amount > 0));

-- 4. payments child table
CREATE TABLE ticket_payments (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  ticket_id   BIGINT UNSIGNED NOT NULL,
  amount      DECIMAL(10,2)   NOT NULL,
  paid_on     DATE            NOT NULL,
  method      VARCHAR(10)     NOT NULL DEFAULT 'cash',
  note        VARCHAR(100)    NULL,
  created_by  BIGINT UNSIGNED NOT NULL,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_tp_ticket (ticket_id, paid_on, id),
  KEY idx_tp_paid_on (paid_on),
  KEY idx_tp_created_by (created_by),
  CONSTRAINT chk_tp_amount CHECK (amount > 0 AND amount <= 100000),
  CONSTRAINT chk_tp_method CHECK (method IN ('cash', 'upi', 'other')),
  CONSTRAINT fk_tp_ticket  FOREIGN KEY (ticket_id)  REFERENCES tickets(id) ON DELETE RESTRICT,
  CONSTRAINT fk_tp_created FOREIGN KEY (created_by) REFERENCES admins(id)  ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 5. existing advance amounts become the first payment
INSERT INTO ticket_payments (ticket_id, amount, paid_on, note, created_by, created_at)
SELECT id, advance_amount, ticket_date, 'Advance', created_by, created_at
FROM tickets WHERE advance_amount > 0;
