BEGIN;
ALTER TABLE plus_campaigns DROP CONSTRAINT IF EXISTS plus_campaigns_months_check,
 ADD CONSTRAINT plus_campaigns_months_check CHECK (months IN (1,3,12));
ALTER TABLE plus_orders DROP CONSTRAINT IF EXISTS plus_orders_months_check,
 ADD CONSTRAINT plus_orders_months_check CHECK (months IN (1,3,12));
UPDATE plus_campaigns SET cents=111,months=3
 WHERE code='christmas' AND cents=333 AND months=12;
COMMIT;
