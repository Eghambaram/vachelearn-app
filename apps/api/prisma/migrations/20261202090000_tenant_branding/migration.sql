-- Slice 3.8a: asset purpose (D-149) and tenant branding (D-146–D-148).

-- CreateEnum
CREATE TYPE "asset_purpose" AS ENUM ('course_cover', 'lesson_file', 'tenant_logo');

-- Asset purpose: backfilled from the kind (D-149: image → course_cover, else lesson_file), then required.
ALTER TABLE "assets" ADD COLUMN "purpose" "asset_purpose";
UPDATE "assets" SET "purpose" = CASE WHEN "kind" = 'image' THEN 'course_cover'::"asset_purpose"
                                     ELSE 'lesson_file'::"asset_purpose" END;
ALTER TABLE "assets" ALTER COLUMN "purpose" SET NOT NULL;
-- A purpose fits its kind: covers and logos are images; lesson files are documents or videos.
ALTER TABLE "assets" ADD CONSTRAINT "assets_purpose_kind_check" CHECK (
  ("purpose" IN ('course_cover', 'tenant_logo') AND "kind" = 'image')
  OR ("purpose" = 'lesson_file' AND "kind" IN ('document', 'video'))
);

-- CreateTable
CREATE TABLE "tenant_brandings" (
    "tenant_id" UUID NOT NULL,
    "primary_color" CHAR(7),
    "logo_asset_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "tenant_brandings_pkey" PRIMARY KEY ("tenant_id"),
    -- Lower-case #rrggbb (the API normalises input); contrast (D-146) is checked by the API.
    CONSTRAINT "tenant_brandings_primary_color_check" CHECK ("primary_color" ~ '^#[0-9a-f]{6}$'),
    CONSTRAINT "tenant_brandings_version_check" CHECK ("version" > 0)
);

-- AddForeignKey
ALTER TABLE "tenant_brandings" ADD CONSTRAINT "tenant_brandings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The logo is an asset of the same tenant (composite FK: a cross-tenant logo is impossible in the database).
ALTER TABLE "tenant_brandings" ADD CONSTRAINT "tenant_brandings_tenant_id_logo_asset_id_fkey" FOREIGN KEY ("tenant_id", "logo_asset_id") REFERENCES "assets"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- D-149: the purpose is fixed at upload, like the rest of a stored file.
CREATE OR REPLACE FUNCTION assets_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'assets_immutable: an asset is never deleted';
  END IF;
  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.kind IS DISTINCT FROM OLD.kind
     OR NEW.purpose IS DISTINCT FROM OLD.purpose
     OR NEW.storage_key IS DISTINCT FROM OLD.storage_key OR NEW.content_type IS DISTINCT FROM OLD.content_type
     OR NEW.size_bytes IS DISTINCT FROM OLD.size_bytes OR NEW.sha256 IS DISTINCT FROM OLD.sha256
     OR NEW.file_name IS DISTINCT FROM OLD.file_name OR NEW.provider IS DISTINCT FROM OLD.provider
     OR NEW.scan_status IS DISTINCT FROM OLD.scan_status OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.created_by_id IS DISTINCT FROM OLD.created_by_id THEN
    RAISE EXCEPTION 'assets_immutable: a stored file never changes';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND OLD.status <> 'processing' THEN
    RAISE EXCEPTION 'assets_immutable: only a processing asset becomes ready or failed';
  END IF;
  IF OLD.status <> 'processing' AND (NEW.provider_ref IS DISTINCT FROM OLD.provider_ref
     OR NEW.failure_reason IS DISTINCT FROM OLD.failure_reason) THEN
    RAISE EXCEPTION 'assets_immutable: a finished asset never changes';
  END IF;
  RETURN NEW;
END $$;

-- D-133, D-149: a course cover is a ready image uploaded as a course cover.
CREATE OR REPLACE FUNCTION course_versions_cover_is_image() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  a_kind asset_kind;
  a_purpose asset_purpose;
  a_status asset_status;
BEGIN
  IF NEW.cover_asset_id IS NULL OR (TG_OP = 'UPDATE' AND NEW.cover_asset_id IS NOT DISTINCT FROM OLD.cover_asset_id) THEN
    RETURN NEW;
  END IF;
  SELECT kind, purpose, status INTO a_kind, a_purpose, a_status
    FROM assets WHERE id = NEW.cover_asset_id AND tenant_id = NEW.tenant_id;
  IF a_kind IS DISTINCT FROM 'image' OR a_status IS DISTINCT FROM 'ready' THEN
    RAISE EXCEPTION 'course_versions_cover_is_image: a course cover is a ready image';
  END IF;
  IF a_purpose IS DISTINCT FROM 'course_cover' THEN
    RAISE EXCEPTION 'course_versions_cover_is_image: this image was not uploaded as a course cover';
  END IF;
  RETURN NEW;
END $$;

-- D-136, D-149: a lesson's file matches its type, is not failed, and was uploaded as a lesson file.
CREATE OR REPLACE FUNCTION lessons_asset_fits() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  a_kind asset_kind;
  a_purpose asset_purpose;
  a_status asset_status;
BEGIN
  IF NEW.asset_id IS NULL OR (TG_OP = 'UPDATE' AND NEW.asset_id IS NOT DISTINCT FROM OLD.asset_id) THEN
    RETURN NEW;
  END IF;
  SELECT kind, purpose, status INTO a_kind, a_purpose, a_status
    FROM assets WHERE id = NEW.asset_id AND tenant_id = NEW.tenant_id;
  IF a_kind IS DISTINCT FROM (CASE NEW.type WHEN 'video' THEN 'video' ELSE 'document' END)::asset_kind THEN
    RAISE EXCEPTION 'lessons_asset_fits: the file kind does not match the lesson type';
  END IF;
  IF a_status = 'failed' THEN
    RAISE EXCEPTION 'lessons_asset_fits: a failed file cannot be attached';
  END IF;
  IF a_purpose IS DISTINCT FROM 'lesson_file' THEN
    RAISE EXCEPTION 'lessons_asset_fits: this file was not uploaded as a lesson file';
  END IF;
  RETURN NEW;
END $$;

-- D-148, D-149: a tenant logo is a ready image uploaded as a logo (the composite FK keeps it in the same tenant).
CREATE FUNCTION tenant_brandings_logo_fits() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  a_kind asset_kind;
  a_purpose asset_purpose;
  a_status asset_status;
BEGIN
  IF NEW.logo_asset_id IS NULL OR (TG_OP = 'UPDATE' AND NEW.logo_asset_id IS NOT DISTINCT FROM OLD.logo_asset_id) THEN
    RETURN NEW;
  END IF;
  SELECT kind, purpose, status INTO a_kind, a_purpose, a_status
    FROM assets WHERE id = NEW.logo_asset_id AND tenant_id = NEW.tenant_id;
  IF a_kind IS DISTINCT FROM 'image' OR a_purpose IS DISTINCT FROM 'tenant_logo' OR a_status IS DISTINCT FROM 'ready' THEN
    RAISE EXCEPTION 'tenant_brandings_logo_fits: a logo is a ready image uploaded as a logo';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tenant_brandings_logo_fits BEFORE INSERT OR UPDATE OF logo_asset_id ON tenant_brandings
  FOR EACH ROW EXECUTE FUNCTION tenant_brandings_logo_fits();
