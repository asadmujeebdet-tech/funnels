ALTER TABLE "features" ADD COLUMN IF NOT EXISTS "sort_order" INTEGER NOT NULL DEFAULT 0;

WITH ordered_features AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (PARTITION BY "apps_id" ORDER BY "created_at" ASC, "id" ASC) - 1 AS position
  FROM "features"
)
UPDATE "features" AS feature
SET "sort_order" = ordered_features.position
FROM ordered_features
WHERE feature."id" = ordered_features."id";

CREATE INDEX IF NOT EXISTS "features_apps_id_sort_order_idx" ON "features"("apps_id", "sort_order");
