-- Additive PostgreSQL migration for Page identity; independent of Cash.
BEGIN;
CREATE TABLE IF NOT EXISTS page_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issuer text NOT NULL,
  subject text NOT NULL,
  handle text NOT NULL UNIQUE CHECK (handle ~ '^[a-z0-9_]{3,40}$'),
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 60),
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio)<=500),
  discoverable boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(issuer,subject)
);
CREATE TABLE IF NOT EXISTS page_characters (
  profile_id uuid PRIMARY KEY REFERENCES page_profiles(id) ON DELETE CASCADE,
  revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
  rig_version text NOT NULL,
  asset_key text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Private photo inputs are not public profile fields. Store object keys only.
CREATE TABLE IF NOT EXISTS page_character_inputs (
  profile_id uuid NOT NULL REFERENCES page_profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK(kind IN ('selfie','full_body')),
  object_key text NOT NULL UNIQUE,
  consent_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY(profile_id,kind)
);
COMMIT;
