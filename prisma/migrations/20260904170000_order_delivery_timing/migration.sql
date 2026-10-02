-- AlterTable
ALTER TABLE "orders" ADD COLUMN "accepted_at" TIMESTAMP(3),
ADD COLUMN "delivered_at" TIMESTAMP(3),
ADD COLUMN "delivery_duration_seconds" INTEGER;
