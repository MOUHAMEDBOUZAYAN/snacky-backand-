-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'LIVREUR';

-- AlterTable users
ALTER TABLE "users" ADD COLUMN "commission_percent" DECIMAL(5,2);

-- AlterTable orders
ALTER TABLE "orders" ADD COLUMN "assigned_driver_id" UUID;
ALTER TABLE "orders" ADD COLUMN "driver_commission_amount" DECIMAL(10,2);
ALTER TABLE "orders" ADD COLUMN "driver_paid_out" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "orders" ADD COLUMN "driver_paid_out_at" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_assigned_driver_id_fkey" FOREIGN KEY ("assigned_driver_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "orders_assigned_driver_id_idx" ON "orders"("assigned_driver_id");
CREATE INDEX "orders_type_status_assigned_driver_id_idx" ON "orders"("type", "status", "assigned_driver_id");
CREATE INDEX "orders_assigned_driver_id_status_driver_paid_out_idx" ON "orders"("assigned_driver_id", "status", "driver_paid_out");
