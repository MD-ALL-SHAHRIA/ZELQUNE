-- Orders staff type in (WhatsApp, Facebook, phone) have no cart: they record who entered them.
-- All or nothing: an interrupted run must not leave the table without its cart rule.
BEGIN;

ALTER TABLE "orders" ADD COLUMN "entered_by" TEXT;

ALTER TABLE "orders" DROP CONSTRAINT "orders_cart_unless_b2b";
ALTER TABLE "orders" ADD CONSTRAINT "orders_cart_unless_b2b_or_manual"
  CHECK ("cart_id" IS NOT NULL OR "channel" = 'B2B' OR "entered_by" IS NOT NULL);

COMMIT;
