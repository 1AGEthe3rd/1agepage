BEGIN;
CREATE TABLE IF NOT EXISTS plus_payment_settings(
 network text PRIMARY KEY CHECK(network IN ('devnet','mainnet-beta')),
 revision integer NOT NULL DEFAULT 0,
 settings jsonb NOT NULL DEFAULT '{}',
 checked_at timestamptz,
 requested_by uuid REFERENCES page_profiles(id),
 requested_at timestamptz
);
INSERT INTO plus_payment_settings(network) VALUES ('devnet'),('mainnet-beta') ON CONFLICT DO NOTHING;
COMMIT;
