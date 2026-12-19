BEGIN;
ALTER TABLE page_characters ADD COLUMN IF NOT EXISTS model_glb bytea;
ALTER TABLE page_characters ADD COLUMN IF NOT EXISTS appearance jsonb;
COMMIT;
