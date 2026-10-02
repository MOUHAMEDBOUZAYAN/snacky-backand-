-- Backfill slug from English name before enforcing NOT NULL + unique.
ALTER TABLE "categories" ADD COLUMN "slug" TEXT;

UPDATE "categories"
SET "slug" = LOWER(REGEXP_REPLACE(TRIM("name"), '\s+', '-', 'g'))
WHERE "slug" IS NULL;

UPDATE "categories"
SET "slug" = 'category-' || "id"
WHERE "slug" IS NULL OR "slug" = '';

ALTER TABLE "categories" ALTER COLUMN "slug" SET NOT NULL;

CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");
