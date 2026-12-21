-- Making time as a range ("3–5 days"): the shortest number of days; null = one number.
ALTER TABLE "products" ADD COLUMN     "lead_time_min_days" INTEGER;
