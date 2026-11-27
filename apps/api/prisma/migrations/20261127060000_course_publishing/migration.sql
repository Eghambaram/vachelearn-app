-- Slice 3.6: publishing, versions, archive (D-140, D-141, D-142).

-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "current_published_version_id" UUID;

-- AlterTable
ALTER TABLE "course_versions" ADD COLUMN     "version_note" VARCHAR(500);

-- CreateIndex
CREATE UNIQUE INDEX "courses_tenant_id_current_published_version_id_key" ON "courses"("tenant_id", "current_published_version_id");

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_tenant_id_current_published_version_id_fkey" FOREIGN KEY ("tenant_id", "current_published_version_id") REFERENCES "course_versions"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- D-141: the note is given at publish (a draft has none) and is not blank.
ALTER TABLE "course_versions"
  ADD CONSTRAINT "course_versions_note_at_publish" CHECK (
    "version_note" IS NULL OR ("status" = 'published' AND char_length(btrim("version_note")) BETWEEN 1 AND 500));

-- D-141: the current published version is a published version of this course; once set it only moves to a higher
-- version number and is never cleared.
CREATE FUNCTION courses_current_version_valid() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_course uuid;
  v_status course_version_status;
  v_number int;
  v_old_number int;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.current_published_version_id IS NOT DISTINCT FROM OLD.current_published_version_id THEN
    RETURN NEW;
  END IF;
  IF NEW.current_published_version_id IS NULL THEN
    IF TG_OP = 'UPDATE' THEN
      RAISE EXCEPTION 'courses_current_version_valid: the current published version is never cleared';
    END IF;
    RETURN NEW;
  END IF;
  SELECT course_id, status, version_number INTO v_course, v_status, v_number
    FROM course_versions WHERE id = NEW.current_published_version_id AND tenant_id = NEW.tenant_id;
  IF v_course IS DISTINCT FROM NEW.id OR v_status IS DISTINCT FROM 'published' THEN
    RAISE EXCEPTION 'courses_current_version_valid: must be a published version of this course';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.current_published_version_id IS NOT NULL THEN
    SELECT version_number INTO v_old_number FROM course_versions WHERE id = OLD.current_published_version_id;
    IF v_number <= v_old_number THEN
      RAISE EXCEPTION 'courses_current_version_valid: the current version only moves forward';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER courses_current_version_valid BEFORE INSERT OR UPDATE ON courses
  FOR EACH ROW EXECUTE FUNCTION courses_current_version_valid();

-- D-142: an archived course's draft is frozen — no new draft, no edit, no publish, no discard. NULL (the version or
-- its course is gone, e.g. a draft being discarded takes its rows with it) is not this rule's concern. The course row
-- is read FOR SHARE (isolation audit 3.6a): a change in flight makes an archive wait for it, and a change arriving
-- during an archive waits and then sees the archived status, so an archived course never ends up with a changed draft.
CREATE FUNCTION course_archived(p_version_id uuid) RETURNS boolean LANGUAGE sql VOLATILE SET search_path = public, pg_temp AS $$
  SELECT c.status = 'archived' FROM course_versions v JOIN courses c ON c.id = v.course_id WHERE v.id = p_version_id
  FOR SHARE OF c
$$;

CREATE FUNCTION course_versions_course_active() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_course uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.course_id ELSE NEW.course_id END;
BEGIN
  IF (SELECT status FROM courses WHERE id = v_course FOR SHARE) = 'archived' THEN
    RAISE EXCEPTION 'course_versions_course_active: an archived course''s versions cannot change';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER course_versions_course_active BEFORE INSERT OR UPDATE OR DELETE ON course_versions
  FOR EACH ROW EXECUTE FUNCTION course_versions_course_active();

-- The outline and tag rules (3.3, 3.5) with the D-142 check added; otherwise unchanged.
CREATE OR REPLACE FUNCTION course_content_frozen() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_id uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.course_version_id ELSE NEW.course_version_id END;
  v_status course_version_status;
BEGIN
  SELECT status INTO v_status FROM course_versions WHERE id = v_id FOR UPDATE;
  -- NULL: the draft itself is being deleted and this row goes with it.
  IF v_status IS NOT NULL AND v_status <> 'draft' THEN
    RAISE EXCEPTION 'course_content_frozen: a published version''s outline cannot change';
  END IF;
  IF v_status IS NOT NULL AND course_archived(v_id) THEN
    RAISE EXCEPTION 'course_content_frozen: an archived course''s outline cannot change';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.course_version_id IS DISTINCT FROM OLD.course_version_id THEN
      RAISE EXCEPTION 'course_content_frozen: content never moves version or tenant';
    END IF;
  END IF;
  -- Nested, not AND-ed: PL/pgSQL does not short-circuit, and each table's columns exist only on that table.
  IF TG_TABLE_NAME = 'course_modules' THEN
    IF TG_OP = 'INSERT' AND (SELECT count(*) FROM course_modules WHERE course_version_id = v_id) >= 50 THEN
      RAISE EXCEPTION 'course_content_frozen: at most 50 modules per version';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.type IS DISTINCT FROM OLD.type OR NEW.completion_rule IS DISTINCT FROM OLD.completion_rule THEN
      RAISE EXCEPTION 'course_content_frozen: a lesson''s type and completion rule never change';
    END IF;
    IF NEW.module_id IS NOT DISTINCT FROM OLD.module_id THEN
      RETURN NEW;
    END IF;
  END IF;
  -- A lesson inserted, or moved to another module.
  IF (SELECT count(*) FROM lessons WHERE module_id = NEW.module_id) >= 100 THEN
    RAISE EXCEPTION 'course_content_frozen: at most 100 lessons per module';
  END IF;
  IF TG_OP = 'INSERT' AND (SELECT count(*) FROM lessons WHERE course_version_id = v_id) >= 500 THEN
    RAISE EXCEPTION 'course_content_frozen: at most 500 lessons per version';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION course_version_tags_frozen() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_id uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.course_version_id ELSE NEW.course_version_id END;
  v_status course_version_status;
BEGIN
  SELECT status INTO v_status FROM course_versions WHERE id = v_id FOR UPDATE;
  IF v_status = 'published' THEN
    RAISE EXCEPTION 'course_version_tags_frozen: a published version''s tags cannot change';
  END IF;
  IF v_status IS NOT NULL AND course_archived(v_id) THEN
    RAISE EXCEPTION 'course_version_tags_frozen: an archived course''s tags cannot change';
  END IF;
  IF TG_OP = 'INSERT' AND (SELECT count(*) FROM course_version_tags WHERE course_version_id = v_id) >= 10 THEN
    RAISE EXCEPTION 'course_version_tags_frozen: at most 10 tags per version';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'course_version_tags_frozen: tag links are added or removed, not changed';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
