BEGIN;
CREATE TABLE IF NOT EXISTS plus_campaigns(
 code text PRIMARY KEY CHECK(code ~ '^[a-z0-9_-]{1,30}$'), cents int NOT NULL CHECK(cents BETWEEN 1 AND 333),
 months integer NOT NULL CHECK(months IN (1,12)), starts timestamptz NOT NULL, ends timestamptz NOT NULL,
 public boolean NOT NULL DEFAULT false, CHECK(ends>starts));
INSERT INTO plus_campaigns VALUES('christmas',333,12,'2026-12-01T00:00:00Z','2027-02-01T08:00:00Z',true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS plus_orders(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), profile uuid NOT NULL REFERENCES page_profiles(id),
 reference text UNIQUE NOT NULL, network text NOT NULL CHECK(network IN ('devnet','mainnet-beta')),
 treasury text NOT NULL, ata text NOT NULL, cents integer NOT NULL CHECK(cents BETWEEN 1 AND 333),
 months integer NOT NULL CHECK(months IN (1,12)), campaign text REFERENCES plus_campaigns(code),
 created_at timestamptz DEFAULT now(), expires_at timestamptz NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','paid','expired','failed','review')),
 signature text UNIQUE, activated timestamptz, valid_until timestamptz,
 CHECK(state<>'paid' OR (signature IS NOT NULL AND valid_until>activated AND activated IS NOT NULL AND valid_until IS NOT NULL)));
CREATE UNIQUE INDEX IF NOT EXISTS plus_pending ON plus_orders(profile,network) WHERE state='pending';
CREATE INDEX IF NOT EXISTS plus_history ON plus_orders(profile,network,valid_until DESC);
CREATE TABLE IF NOT EXISTS plus_audit(
 order_id uuid REFERENCES plus_orders(id), signature text NOT NULL, outcome text NOT NULL, recorded timestamptz DEFAULT now(),
 PRIMARY KEY(order_id,signature));
CREATE TABLE IF NOT EXISTS plus_metrics(
 day date DEFAULT current_date, event text, source text, hits bigint NOT NULL DEFAULT 1, PRIMARY KEY(day,event,source));
CREATE TABLE IF NOT EXISTS plus_admin_log(
 actor uuid NOT NULL, action text NOT NULL, recorded timestamptz DEFAULT now());
COMMIT;
