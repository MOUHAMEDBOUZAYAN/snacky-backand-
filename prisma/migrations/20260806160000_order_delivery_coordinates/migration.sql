-- AlterTable
ALTER TABLE "orders" ADD COLUMN "delivery_address_detail" TEXT;
ALTER TABLE "orders" ADD COLUMN "delivery_latitude" DECIMAL(10,7);
ALTER TABLE "orders" ADD COLUMN "delivery_longitude" DECIMAL(10,7);
