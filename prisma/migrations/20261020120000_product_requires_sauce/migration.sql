-- AlterTable
ALTER TABLE "menu_items" ADD COLUMN "requires_sauce" BOOLEAN NOT NULL DEFAULT false;

-- Global sauce catalog rows have no category.
ALTER TABLE "sauces" ALTER COLUMN "category_id" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "sauces_is_active_sort_order_idx" ON "sauces"("is_active", "sort_order");
