-- CreateSequence
CREATE SEQUENCE "orders_order_number_seq";

-- AlterTable: add nullable first so we can backfill existing rows in createdAt order
ALTER TABLE "orders" ADD COLUMN "order_number" INTEGER;

-- Backfill existing orders (oldest first → 1, 2, 3, …)
UPDATE "orders" AS o
SET "order_number" = sub.rn
FROM (
  SELECT "id", ROW_NUMBER() OVER (ORDER BY "created_at" ASC, "id" ASC) AS rn
  FROM "orders"
) AS sub
WHERE o."id" = sub."id";

-- Empty table: nothing to backfill; sequence still starts at 1
ALTER TABLE "orders" ALTER COLUMN "order_number" SET NOT NULL;
ALTER TABLE "orders" ALTER COLUMN "order_number" SET DEFAULT nextval('orders_order_number_seq');
ALTER SEQUENCE "orders_order_number_seq" OWNED BY "orders"."order_number";

-- Continue after the highest backfilled number (or 1 if none)
SELECT setval(
  'orders_order_number_seq',
  GREATEST(COALESCE((SELECT MAX("order_number") FROM "orders"), 0), 1),
  COALESCE((SELECT MAX("order_number") FROM "orders"), 0) > 0
);

-- CreateIndex
CREATE UNIQUE INDEX "orders_order_number_key" ON "orders"("order_number");
