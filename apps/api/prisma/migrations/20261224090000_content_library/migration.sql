-- CreateTable
CREATE TABLE "content_items" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" VARCHAR(2000),
    "language" VARCHAR(35),
    "duration_minutes" INTEGER,
    "status" "catalog_item_status" NOT NULL DEFAULT 'active',
    "archived_at" TIMESTAMPTZ(3),
    "archived_reason" VARCHAR(500),
    "archived_by_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "content_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "content_items_tenant_id_status_created_at_idx" ON "content_items"("tenant_id", "status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "content_items_tenant_id_id_key" ON "content_items"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "content_items_tenant_id_asset_id_key" ON "content_items"("tenant_id", "asset_id");

-- AddForeignKey
ALTER TABLE "content_items" ADD CONSTRAINT "content_items_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_items" ADD CONSTRAINT "content_items_tenant_id_asset_id_fkey" FOREIGN KEY ("tenant_id", "asset_id") REFERENCES "assets"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Content library (3.9a, D-158): bounds and a recorded archive, as for categories.
ALTER TABLE "content_items"
  ADD CONSTRAINT "content_items_title_bounds" CHECK (char_length(btrim("title")) BETWEEN 1 AND 200),
  ADD CONSTRAINT "content_items_duration_bounds" CHECK ("duration_minutes" IS NULL OR "duration_minutes" BETWEEN 1 AND 1440),
  ADD CONSTRAINT "content_items_version_positive" CHECK ("version" >= 1),
  ADD CONSTRAINT "content_items_archive_recorded" CHECK (
    ("status" = 'archived') = ("archived_at" IS NOT NULL)
    AND ("status" <> 'archived' OR ("archived_by_id" IS NOT NULL AND char_length(btrim(coalesce("archived_reason", ''))) >= 1)));

-- Only lesson files (videos and documents) belong in the library: never a cover or a logo.
CREATE FUNCTION content_items_lesson_file_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "assets"
    WHERE "tenant_id" = NEW."tenant_id" AND "id" = NEW."asset_id" AND "purpose" = 'lesson_file'
  ) THEN
    RAISE EXCEPTION 'content item asset must be a lesson file' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "content_items_lesson_file_only" BEFORE INSERT OR UPDATE OF "asset_id", "tenant_id" ON "content_items"
  FOR EACH ROW EXECUTE FUNCTION content_items_lesson_file_only();

-- Every existing lesson file joins the library, titled from its file name (D-158: one library).
INSERT INTO "content_items" ("tenant_id", "asset_id", "title", "created_at", "created_by_id", "updated_at")
SELECT a."tenant_id", a."id",
       left(coalesce(nullif(btrim(regexp_replace(a."file_name", '\.[^.]{1,10}$', '')), ''), 'Untitled file'), 200),
       a."created_at", a."created_by_id", CURRENT_TIMESTAMP
FROM "assets" a
WHERE a."purpose" = 'lesson_file';
