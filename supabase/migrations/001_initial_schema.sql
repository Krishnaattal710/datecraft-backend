-- ============================================================
-- DateCraft Database Schema
-- Run this in Supabase SQL Editor: supabase.com → SQL Editor
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── BOOKINGS ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS bookings (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Who's booking
  your_name        TEXT NOT NULL,
  your_phone       TEXT NOT NULL,
  your_email       TEXT,

  -- The date
  partner_name     TEXT NOT NULL,
  occasion         TEXT NOT NULL,
  date_of_plan     DATE NOT NULL,
  plan             TEXT NOT NULL CHECK (plan IN ('Spark','Romance','Fairytale')),
  food_pref        TEXT,
  vibes            TEXT[],
  special_note     TEXT,

  -- Status flow
  status           TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending','confirmed','payment_pending','paid','in_progress','completed','cancelled')),

  -- Payment
  plan_price_inr   INT NOT NULL,    -- e.g. 6000
  advance_inr      INT NOT NULL,    -- 50% = 3000
  amount_paid_inr  INT DEFAULT 0,
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,

  -- Host notes
  assigned_venue   TEXT,
  planner_note     TEXT,
  host_confirmed_at TIMESTAMPTZ,
  completed_at     TIMESTAMPTZ
);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER bookings_updated_at
  BEFORE UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ── EARLY BIRD CLAIMS ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS early_bird_claims (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  eb_party_id  TEXT NOT NULL,   -- matches earlyBirds[].id in frontend
  party_name   TEXT NOT NULL,
  name         TEXT NOT NULL,
  phone        TEXT NOT NULL,
  email        TEXT,
  instagram    TEXT,
  group_size   TEXT,
  perks        TEXT[],

  status       TEXT NOT NULL DEFAULT 'claimed'
               CHECK (status IN ('claimed','confirmed','cancelled'))
);

-- ── AI CHAT SESSIONS ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ai_sessions (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  session_id   TEXT NOT NULL UNIQUE,
  messages     JSONB NOT NULL DEFAULT '[]',
  booking_id   UUID REFERENCES bookings(id)
);

-- ── ROW LEVEL SECURITY ───────────────────────────────────────────────────────
ALTER TABLE bookings         ENABLE ROW LEVEL SECURITY;
ALTER TABLE early_bird_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_sessions      ENABLE ROW LEVEL SECURITY;

-- Service key (used by backend) bypasses RLS — public can only insert bookings
CREATE POLICY "public_insert_bookings" ON bookings
  FOR INSERT WITH CHECK (true);

CREATE POLICY "public_insert_eb_claims" ON early_bird_claims
  FOR INSERT WITH CHECK (true);

CREATE POLICY "public_insert_ai_sessions" ON ai_sessions
  FOR INSERT WITH CHECK (true);

CREATE POLICY "public_update_ai_sessions" ON ai_sessions
  FOR UPDATE USING (true);

-- ── INDEXES ───────────────────────────────────────────────────────────────────
CREATE INDEX idx_bookings_status      ON bookings(status);
CREATE INDEX idx_bookings_date        ON bookings(date_of_plan);
CREATE INDEX idx_bookings_phone       ON bookings(your_phone);
CREATE INDEX idx_eb_claims_party      ON early_bird_claims(eb_party_id);
CREATE INDEX idx_ai_sessions_session  ON ai_sessions(session_id);

-- ── USEFUL VIEWS ─────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW booking_summary AS
SELECT
  id,
  created_at,
  your_name,
  your_phone,
  partner_name,
  occasion,
  date_of_plan,
  plan,
  status,
  plan_price_inr,
  advance_inr,
  amount_paid_inr,
  assigned_venue,
  planner_note
FROM bookings
ORDER BY created_at DESC;
