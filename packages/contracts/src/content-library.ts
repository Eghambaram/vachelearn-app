import { z } from 'zod';
import { AssetStatus } from './assets';
import { Cursor, IsoInstant, ListLimit, cursorPage } from './common';
import { CatalogItemStatus, PlainLabel, RowVersion } from './course-admin';
import { LifecycleBody } from './tenancy';

/*
 * Content library (Slice 3.9a; D-158; matrix `content.read`, `content.manage`). One entry per video or document file
 * of the tenant, reusable in any lesson. Files are uploaded with `POST /assets` (lesson uploads join the library too,
 * titled from the file name); the library adds a title, description, language and duration. Archived, never deleted:
 * lessons that already use the file keep it, and an archived entry cannot be newly attached.
 */

export const ContentItemKind = z.enum(['video', 'document']);
export type ContentItemKind = z.infer<typeof ContentItemKind>;

export const ContentItemTitle = PlainLabel(1, 200, { joiners: true });
const Description = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/u.test(v), {
    message: 'control or bidi-override characters are not allowed',
  });
/** BCP 47, e.g. `en`, `hi-IN`. */
export const ContentLanguage = z
  .string()
  .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/)
  .max(35);

export const ContentItemSummary = z.object({
  id: z.uuid(),
  title: z.string(),
  kind: ContentItemKind,
  status: CatalogItemStatus,
  /** The file behind it: processing until a video is ready. */
  file: z.object({
    assetId: z.uuid(),
    status: AssetStatus,
    fileName: z.string(),
    contentType: z.string(),
    sizeBytes: z.number().int().positive(),
  }),
  language: z.string().nullable(),
  durationMinutes: z.number().int().nullable(),
  /** Lessons (in drafts and published versions) that use the file. */
  usedInLessons: z.number().int().min(0),
  createdAt: IsoInstant,
  updatedAt: IsoInstant,
});
export type ContentItemSummary = z.infer<typeof ContentItemSummary>;

export const ContentItemUsage = z.object({
  courseId: z.uuid(),
  courseTitle: z.string(),
  /** null for the draft. */
  versionNumber: z.number().int().nullable(),
  versionStatus: z.enum(['draft', 'published']),
  lessonId: z.uuid(),
  lessonTitle: z.string(),
});
export type ContentItemUsage = z.infer<typeof ContentItemUsage>;

export const ContentItemView = ContentItemSummary.extend({
  description: z.string().nullable(),
  version: RowVersion,
  archivedAt: IsoInstant.nullable(),
  archivedReason: z.string().nullable(),
  createdBy: z.object({ displayName: z.string() }).nullable(),
  usage: z.array(ContentItemUsage),
});
export type ContentItemView = z.infer<typeof ContentItemView>;

/** `GET /content-items`: newest first (default) or by title. `status` defaults to active. */
export const ContentItemListQuery = z.strictObject({
  search: z.string().trim().min(1).max(100).optional(),
  kind: ContentItemKind.optional(),
  status: CatalogItemStatus.default('active'),
  sort: z.enum(['newest', 'title']).default('newest'),
  cursor: Cursor.optional(),
  limit: ListLimit,
});
export type ContentItemListQuery = z.input<typeof ContentItemListQuery>;

export const ContentItemListPage = cursorPage(ContentItemSummary);
export type ContentItemListPage = z.infer<typeof ContentItemListPage>;

/** `PATCH /content-items/:id`: only the fields sent change; a stale `version` → 409. */
export const UpdateContentItemBody = z
  .strictObject({
    version: RowVersion,
    title: ContentItemTitle.optional(),
    description: Description.nullable().optional(),
    language: ContentLanguage.nullable().optional(),
    durationMinutes: z.number().int().min(1).max(1440).nullable().optional(),
  })
  .refine((b) => Object.keys(b).some((k) => k !== 'version'), {
    message: 'Change at least one field',
  });
export type UpdateContentItemBody = z.input<typeof UpdateContentItemBody>;

/** Archive or restore: a reason is always recorded. */
export const ContentItemLifecycleBody = LifecycleBody;
