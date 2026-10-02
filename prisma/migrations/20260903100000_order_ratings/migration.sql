-- CreateTable
CREATE TABLE "order_ratings" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "service_rating" INTEGER NOT NULL,
    "service_comment" TEXT,
    "driver_rating" INTEGER,
    "driver_comment" TEXT,
    "driver_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_ratings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "order_ratings_order_id_key" ON "order_ratings"("order_id");
CREATE INDEX "order_ratings_user_id_idx" ON "order_ratings"("user_id");
CREATE INDEX "order_ratings_driver_id_idx" ON "order_ratings"("driver_id");
CREATE INDEX "order_ratings_created_at_idx" ON "order_ratings"("created_at");
CREATE INDEX "order_ratings_driver_id_created_at_idx" ON "order_ratings"("driver_id", "created_at");

-- AddForeignKey
ALTER TABLE "order_ratings" ADD CONSTRAINT "order_ratings_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_ratings" ADD CONSTRAINT "order_ratings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_ratings" ADD CONSTRAINT "order_ratings_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
