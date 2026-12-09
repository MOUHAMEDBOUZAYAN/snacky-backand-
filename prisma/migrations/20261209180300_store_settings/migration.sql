-- CreateTable
CREATE TABLE IF NOT EXISTS "store_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "open_time" TEXT NOT NULL DEFAULT '10:00',
    "close_time" TEXT NOT NULL DEFAULT '23:00',
    "manual_closed" BOOLEAN NOT NULL DEFAULT false,
    "closed_message" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_settings_pkey" PRIMARY KEY ("id")
);

-- Seed singleton default row
INSERT INTO "store_settings" ("id", "open_time", "close_time", "manual_closed", "updated_at")
VALUES ('default', '10:00', '23:00', false, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
