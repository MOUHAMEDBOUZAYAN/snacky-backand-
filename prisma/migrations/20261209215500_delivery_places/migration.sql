-- CreateTable
CREATE TABLE IF NOT EXISTS "delivery_places" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_places_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "delivery_places_is_active_sort_order_idx" ON "delivery_places"("is_active", "sort_order");

-- Seed initial 5 delivery places (idempotent)
INSERT INTO "delivery_places" ("id", "label", "is_active", "sort_order", "created_at", "updated_at")
VALUES
    ('place-fst', 'Devant Bab FST (Faculté des Sciences et Techniques)', true, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('place-fp', 'Devant Bab FP (Faculté Polydisciplinaire)', true, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('place-cite-u', 'Devant Bab Cité Universitaire principale', true, 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('place-feg', 'Devant Bab FEG', true, 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('place-ens', 'Devant Bab ENS', true, 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
