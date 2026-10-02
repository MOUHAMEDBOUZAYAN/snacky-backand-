-- Backfill any null emails with unique placeholders so NOT NULL can be applied safely.
UPDATE "users"
SET "email" = 'user-' || "id"::text || '@placeholder.local'
WHERE "email" IS NULL;

-- Make email required (unique index already exists from earlier migration).
ALTER TABLE "users" ALTER COLUMN "email" SET NOT NULL;
