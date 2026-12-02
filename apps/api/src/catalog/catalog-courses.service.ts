import { Inject, Injectable } from '@nestjs/common';
import {
  CATALOG_DURATION_BOUNDS,
  type CatalogCourseCard,
  type CatalogCourseDetail,
  type CatalogFilterOptions,
  type CatalogCoursePage,
  CatalogCourseQuery,
  type AssetAccessView,
} from '@vachelearn/contracts';
import type { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client';
import type { RequestContext } from '../access/request-context';
import { AssetsService } from '../assets/assets.service';
import { ApiException } from '../common/errors/api-exception';
import { CURSORS, Cursors, afterCursor, queryKey } from '../common/pagination/keyset';
import { tenantOf } from '../courses/courses.service';
import { PrismaService } from '../prisma/prisma.service';

type ListInput = z.output<typeof CatalogCourseQuery>;

/*
 * The tenant course catalog (Slice 3.7; D-143–D-145). One rule decides what is visible, used by the list, the detail and
 * the cover: a **published** version that is its course's **current** version, whose course is **active** (not
 * archived) and whose visibility is **`catalog`** — in the caller's own tenant. Every `catalog.browse` holder sees the
 * same set (courses belong to the whole tenant, D-127). Anything else answers 404, so existence never leaks.
 */

/** D-143: the visible versions of a tenant. Drafts, earlier versions, archived courses and `assigned_only` never match. */
function visible(tenantId: string): Prisma.CourseVersionWhereInput {
  return {
    tenantId,
    status: 'published',
    visibility: 'catalog',
    currentOf: { is: { tenantId, status: 'active' } },
  };
}

const CARD_SELECT = {
  id: true,
  courseId: true,
  title: true,
  summary: true,
  level: true,
  deliveryMode: true,
  language: true,
  durationMinutes: true,
  coverAssetId: true,
  publishedAt: true,
  category: { select: { id: true, name: true } },
} satisfies Prisma.CourseVersionSelect;
type CardRow = Prisma.CourseVersionGetPayload<{ select: typeof CARD_SELECT }>;

const DETAIL_SELECT = {
  ...CARD_SELECT,
  description: true,
  objectives: true,
  audience: true,
  prerequisites: true,
  versionNumber: true,
  tags: {
    select: { tag: { select: { id: true, name: true } } },
    orderBy: { tag: { name: 'asc' } },
  },
  modules: {
    orderBy: { position: 'asc' },
    select: {
      title: true,
      lessons: {
        orderBy: { position: 'asc' },
        select: { title: true, type: true, required: true, durationMinutes: true },
      },
    },
  },
} satisfies Prisma.CourseVersionSelect;

function card(row: CardRow): CatalogCourseCard {
  return {
    id: row.courseId,
    title: row.title,
    summary: row.summary,
    category: row.category,
    level: row.level,
    deliveryMode: row.deliveryMode,
    language: row.language as CatalogCourseCard['language'],
    durationMinutes: row.durationMinutes,
    hasCover: row.coverAssetId !== null,
    // A published version always has its publish time (CHECK in 3.3).
    publishedAt: (row.publishedAt ?? new Date(0)).toISOString(),
  };
}

/** Filter menus are bounded (CLAUDE.md lists); far above a real tenant's categories or tags. */
const FILTER_OPTIONS_MAX = 500;

@Injectable()
export class CatalogCoursesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly assets: AssetsService,
    @Inject(CURSORS) private readonly cursors: Cursors,
  ) {}

  async list(ctx: RequestContext, input: ListInput): Promise<CatalogCoursePage> {
    const tenantId = tenantOf(ctx);
    const { cursor, ...query } = input;
    // Every holder sees the same set (D-143), so the scope part of the key is the tenant alone.
    const key = queryKey([
      'catalog-courses',
      tenantId,
      query.q ?? '',
      query.categoryId ?? '',
      query.tagId ?? '',
      query.level ?? '',
      query.deliveryMode ?? '',
      query.language ?? '',
      query.duration ?? '',
      query.sort,
      query.limit,
    ]);
    const byTitle = query.sort === 'title';
    const position = cursor
      ? this.cursors.decode(cursor, key, byTitle ? 'string' : 'instant')
      : null;
    const bounds = query.duration ? CATALOG_DURATION_BOUNDS[query.duration] : null;
    const rows = await this.prisma.courseVersion.findMany({
      where: {
        AND: [
          visible(tenantId),
          query.q
            ? {
                OR: [
                  { title: { contains: query.q, mode: 'insensitive' } },
                  { summary: { contains: query.q, mode: 'insensitive' } },
                ],
              }
            : {},
          query.categoryId ? { categoryId: query.categoryId } : {},
          query.tagId ? { tags: { some: { tenantId, tagId: query.tagId } } } : {},
          query.level ? { level: query.level } : {},
          query.deliveryMode ? { deliveryMode: query.deliveryMode } : {},
          query.language ? { language: query.language } : {},
          bounds
            ? {
                durationMinutes: {
                  gte: bounds.min,
                  ...(bounds.max !== null ? { lte: bounds.max } : {}),
                },
              }
            : {},
          position
            ? byTitle
              ? afterCursor('title', 'asc', position.value, position.id)
              : afterCursor('publishedAt', 'desc', position.value, position.id)
            : {},
        ],
      },
      orderBy: byTitle
        ? [{ title: 'asc' }, { id: 'asc' }]
        : [{ publishedAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      select: CARD_SELECT,
    });
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    return {
      data: page.map(card),
      page: {
        limit: query.limit,
        nextCursor:
          rows.length > query.limit && last
            ? this.cursors.encode(
                byTitle ? last.title : (last.publishedAt ?? new Date(0)).toISOString(),
                last.id,
                key,
              )
            : null,
      },
    };
  }

  /**
   * The categories and tags that visible courses carry (D-143): never one only a hidden course uses. Each list is
   * capped (a menu, not a report); a tenant past the cap still filters by search.
   */
  async filters(ctx: RequestContext): Promise<CatalogFilterOptions> {
    const tenantId = tenantOf(ctx);
    const [categories, tags] = await Promise.all([
      this.prisma.category.findMany({
        where: { tenantId, versions: { some: visible(tenantId) } },
        select: { id: true, name: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        take: FILTER_OPTIONS_MAX,
      }),
      this.prisma.tag.findMany({
        where: {
          tenantId,
          versions: { some: { tenantId, version: visible(tenantId) } },
        },
        select: { id: true, name: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        take: FILTER_OPTIONS_MAX,
      }),
    ]);
    return { categories, tags };
  }

  async detail(ctx: RequestContext, courseId: string): Promise<CatalogCourseDetail> {
    const tenantId = tenantOf(ctx);
    const row = await this.prisma.courseVersion.findFirst({
      where: { ...visible(tenantId), courseId },
      select: DETAIL_SELECT,
    });
    if (!row) throw ApiException.notFound();
    const modules = row.modules.map((m) => ({ title: m.title, lessons: m.lessons }));
    return {
      ...card(row),
      description: row.description,
      tags: row.tags.map((t) => t.tag),
      objectives: row.objectives,
      audience: row.audience,
      prerequisites: row.prerequisites,
      versionNumber: row.versionNumber ?? 1,
      modules,
      totals: {
        modules: modules.length,
        lessons: modules.reduce((n, m) => n + m.lessons.length, 0),
      },
    };
  }

  /** D-145: the cover of a visible course's current version; anything else (no cover included) is 404. */
  async cover(ctx: RequestContext, courseId: string): Promise<AssetAccessView> {
    const tenantId = tenantOf(ctx);
    return this.assets.coverAccess(tenantId, { ...visible(tenantId), courseId });
  }
}
