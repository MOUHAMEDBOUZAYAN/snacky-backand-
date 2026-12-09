-- AlterTable
ALTER TABLE "orders"
  ADD COLUMN "daily_number" INTEGER,
  ADD COLUMN "business_date" DATE;

-- CreateTable
CREATE TABLE "order_daily_counters" (
  "business_date" DATE NOT NULL,
  "last_number" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "order_daily_counters_pkey" PRIMARY KEY ("business_date")
);

-- CreateIndex
CREATE UNIQUE INDEX "orders_business_date_daily_number_key" ON "orders"("business_date", "daily_number");

-- CreateIndex
CREATE INDEX "orders_business_date_idx" ON "orders"("business_date");

-- Backfill existing orders (Africa/Casablanca)
WITH ranked AS (
  SELECT
    id,
    (created_at AT TIME ZONE 'Africa/Casablanca')::date AS bdate,
    ROW_NUMBER() OVER (
      PARTITION BY (created_at AT TIME ZONE 'Africa/Casablanca')::date
      ORDER BY created_at, order_number
    ) AS rn
  FROM "orders"
)
UPDATE "orders" o
SET
  business_date = r.bdate,
  daily_number = r.rn
FROM ranked r
WHERE o.id = r.id;

-- Populate order_daily_counters
INSERT INTO "order_daily_counters" ("business_date", "last_number")
SELECT business_date, MAX(daily_number)
FROM "orders"
WHERE business_date IS NOT NULL
GROUP BY business_date
ON CONFLICT ("business_date") DO UPDATE
  SET "last_number" = GREATEST("order_daily_counters"."last_number", EXCLUDED."last_number");
