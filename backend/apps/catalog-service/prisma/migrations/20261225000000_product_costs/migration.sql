-- What makes up a unit cost (filament, printing, light parts, packing...), and the rates every
-- product shares. Admin only.
ALTER TABLE "product_variants" ADD COLUMN     "cost_parts" JSONB;

CREATE TABLE "cost_rates" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "filament_per_kg_paisa" INTEGER NOT NULL,
    "print_hour_paisa" INTEGER NOT NULL,
    "failed_print_percent" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cost_rates_pkey" PRIMARY KEY ("id")
);
