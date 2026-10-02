-- AlterEnum
ALTER TYPE "OrderType" ADD VALUE 'DELIVERY';

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN "payment_method" "PaymentMethod" NOT NULL DEFAULT 'CASH';
ALTER TABLE "orders" ADD COLUMN "delivery_address" TEXT;
ALTER TABLE "orders" ADD COLUMN "delivery_fee" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "order_items" ADD COLUMN "size_id" TEXT;
ALTER TABLE "order_items" ADD COLUMN "size_name" TEXT;
ALTER TABLE "order_items" ADD COLUMN "size_price_delta" DECIMAL(10,2);
ALTER TABLE "order_items" ADD COLUMN "sauce_id" TEXT;
ALTER TABLE "order_items" ADD COLUMN "sauce_name" TEXT;
ALTER TABLE "order_items" ADD COLUMN "sauce_price_delta" DECIMAL(10,2);

-- CreateTable
CREATE TABLE "order_item_extras" (
    "id" TEXT NOT NULL,
    "order_item_id" TEXT NOT NULL,
    "extra_id" TEXT,
    "name" TEXT NOT NULL,
    "price_delta" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "order_item_extras_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "order_item_extras_order_item_id_idx" ON "order_item_extras"("order_item_id");

-- CreateIndex
CREATE INDEX "order_item_extras_extra_id_idx" ON "order_item_extras"("extra_id");

-- CreateIndex
CREATE INDEX "order_items_size_id_idx" ON "order_items"("size_id");

-- CreateIndex
CREATE INDEX "order_items_sauce_id_idx" ON "order_items"("sauce_id");

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_size_id_fkey" FOREIGN KEY ("size_id") REFERENCES "sizes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_sauce_id_fkey" FOREIGN KEY ("sauce_id") REFERENCES "sauces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item_extras" ADD CONSTRAINT "order_item_extras_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item_extras" ADD CONSTRAINT "order_item_extras_extra_id_fkey" FOREIGN KEY ("extra_id") REFERENCES "extras"("id") ON DELETE SET NULL ON UPDATE CASCADE;
