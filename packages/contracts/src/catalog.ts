import { z } from 'zod';
import { Cursor, IsoInstant, ListLimit, cursorPage } from './common';
import { CourseLanguage } from './course-admin';
import { LessonType } from './course-draft';
import { CourseLevel, DeliveryMode } from './courses';

/*
 * The tenant course catalog (Slice 3.7; spec §6; D-143–D-145; matrix `catalog.browse`). Every holder sees the same set:
 * the current published version of active courses whose visibility is `catalog`. Marketing fields only — no lesson
 * content and no file links (D-145). A course that is not visible answers 404. The tenant comes from the session.
 */

/** Duration buckets, in minutes: ≤ 15, 16–60, 61–240, > 240. A course without a duration matches none. */
export const CatalogDuration = z.enum(['max15', 'max60', 'max240', 'over240']);
export type CatalogDuration = z.infer<typeof CatalogDuration>;

/** Inclusive minute bounds of each bucket (`max` null = no upper bound). */
export const CATALOG_DURATION_BOUNDS: Record<CatalogDuration, { min: number; max: number | null }> =
  {
    max15: { min: 1, max: 15 },
    max60: { min: 16, max: 60 },
    max240: { min: 61, max: 240 },
    over240: { min: 241, max: null },
  };

/** `GET /catalog/courses`: `q` matches title or summary; filters narrow; cursors are bound to the query. */
export const CatalogCourseQuery = z.strictObject({
  q: z.string().trim().min(1).max(100).optional(),
  categoryId: z.uuid().optional(),
  tagId: z.uuid().optional(),
  level: CourseLevel.optional(),
  deliveryMode: DeliveryMode.optional(),
  language: CourseLanguage.optional(),
  duration: CatalogDuration.optional(),
  /** `title` A→Z, or `newest` (most recently published first). */
  sort: z.enum(['title', 'newest']).default('title'),
  cursor: Cursor.optional(),
  limit: ListLimit,
});
export type CatalogCourseQuery = z.input<typeof CatalogCourseQuery>;

const NamedRef = z.object({ id: z.uuid(), name: z.string() });

/** One catalog card: the current published version's listing fields. `id` is the course id. */
export const CatalogCourseCard = z.object({
  id: z.uuid(),
  title: z.string(),
  summary: z.string().nullable(),
  category: NamedRef.nullable(),
  level: CourseLevel.nullable(),
  deliveryMode: DeliveryMode.nullable(),
  language: CourseLanguage,
  durationMinutes: z.number().int().nullable(),
  /** Whether a cover exists; it is read through `GET /catalog/courses/:id/cover` (D-145). */
  hasCover: z.boolean(),
  publishedAt: IsoInstant,
});
export type CatalogCourseCard = z.infer<typeof CatalogCourseCard>;

export const CatalogCoursePage = cursorPage(CatalogCourseCard);
export type CatalogCoursePage = z.infer<typeof CatalogCoursePage>;

/** The outline as learners may see it before they are entitled: titles, types and durations only (D-145). */
export const CatalogOutlineModule = z.object({
  title: z.string(),
  lessons: z.array(
    z.object({
      title: z.string(),
      type: LessonType,
      required: z.boolean(),
      durationMinutes: z.number().int().nullable(),
    }),
  ),
});

/** `GET /catalog/courses/:id`: the card plus the rest of the marketing fields and the outline. */
export const CatalogCourseDetail = CatalogCourseCard.extend({
  description: z.string().nullable(),
  tags: z.array(NamedRef),
  objectives: z.array(z.string()),
  audience: z.string().nullable(),
  prerequisites: z.string().nullable(),
  versionNumber: z.number().int().positive(),
  modules: z.array(CatalogOutlineModule),
  totals: z.object({ modules: z.number().int(), lessons: z.number().int() }),
});
export type CatalogCourseDetail = z.infer<typeof CatalogCourseDetail>;

/**
 * `GET /catalog/courses/filters`: the categories and tags on visible courses (D-143), for the catalog's filter menus —
 * learners cannot read the category and tag lists themselves. Sorted by name.
 */
export const CatalogFilterOptions = z.object({
  categories: z.array(NamedRef),
  tags: z.array(NamedRef),
});
export type CatalogFilterOptions = z.infer<typeof CatalogFilterOptions>;
