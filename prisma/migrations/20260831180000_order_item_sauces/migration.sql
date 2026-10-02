-- CreateTable
CREATE TABLE "order_item_sauces" (
    "id" TEXT NOT NULL,
    "order_item_id" TEXT NOT NULL,
    "sauce_id" TEXT,
    "name" TEXT NOT NULL,
    "price_delta" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "order_item_sauces_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "order_item_sauces_order_item_id_idx" ON "order_item_sauces"("order_item_id");

-- CreateIndex
CREATE INDEX "order_item_sauces_sauce_id_idx" ON "order_item_sauces"("sauce_id");

-- AddForeignKey
ALTER TABLE "order_item_sauces" ADD CONSTRAINT "order_item_sauces_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item_sauces" ADD CONSTRAINT "order_item_sauces_sauce_id_fkey" FOREIGN KEY ("sauce_id") REFERENCES "sauces"("id") ON DELETE SET NULL ON UPDATE CASCADE;
