import { Inject, Injectable } from '@nestjs/common';
import type {
  ContentItemListPage,
  ContentItemListQuery,
  ContentItemSummary,
  ContentItemView,
  UpdateContentItemBody,
} from '@vachelearn/contracts';
import type { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client';
import { liveReach } from '../access/reach';
import type { RequestContext } from '../access/request-context';
import { lockTenant } from '../access/tenant-admins';
import { AuditService, type Tx } from '../audit/audit.service';
import { ApiException } from '../common/errors/api-exception';
import { CURSORS, Cursors, afterCursor, queryKey } from '../common/pagination/keyset';
import { PrismaService } from '../prisma/prisma.service';
import { conflict } from '../tenancy/tenants.service';

/*
 * Content library (Slice 3.9a, D-158). One entry per lesson file (video or document) of the tenant: created with the
 * upload (`AssetsService`), here listed, described, archived and restored. Tenant-wide only (`content.read`,
 * `content.manage`, Tenant Admin). Every query is scoped by the session's tenant; another tenant's id reads as 404.
 * Never deleted. An archived item is never newly attached: the attach check in course-content.service reads the item
 * FOR SHARE and refuses archived ones, so an archive and an attach at the same moment are serialised by the row lock.
 */

type ListInput = z.output<typeof ContentItemListQuery>;
type UpdateInput = z.output<typeof UpdateContentItemBody>;

const SUMMARY_SELECT = {
  id: true,
  title: true,
  status: true,
  language: true,
  durationMinutes: true,
  createdAt: true,
  updatedAt: true,
  asset: {
    select: {
      id: true,
      kind: true,
      status: true,
      fileName: true,
      contentType: true,
      sizeBytes: true,
      _count: { select: { lessons: true } },
    },
  },
} as const satisfies Prisma.ContentItemSelect;

type SummaryRow = Prisma.ContentItemGetPayload<{ select: typeof SUMMARY_SELECT }>;

function toSummary(r: SummaryRow): ContentItemSummary {
  return {
    id: r.id,
    title: r.title,
    kind: r.asset.kind === 'video' ? 'video' : 'document',
    status: r.status,
    file: {
      assetId: r.asset.id,
      status: r.asset.status,
      fileName: r.asset.fileName,
      contentType: r.asset.contentType,
      sizeBytes: r.asset.sizeBytes,
    },
    language: r.language,
    durationMinutes: r.durationMinutes,
    usedInLessons: r.asset._count.lessons,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function tenantOf(ctx: RequestContext) {
  if (!ctx.tenant) throw ApiException.notFound();
  return ctx.tenant.tenantId;
}

/** Reads and changes re-check the caller's live tenant-wide grant (a role removed a moment ago no longer works). */
async function assertTenantWide(
  tx: Tx | PrismaService,
  ctx: RequestContext,
  tenantId: string,
  permission: 'content.read' | 'content.manage',
) {
  const reach = await liveReach(tx as Tx, ctx, tenantId, permission);
  if (reach.kind !== 'tenant') throw new ApiException(403, 'FORBIDDEN', 'Forbidden');
}

@Injectable()
export class ContentLibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(CURSORS) private readonly cursors: Cursors,
  ) {}

  async list(ctx: RequestContext, input: ListInput): Promise<ContentItemListPage> {
    const tenantId = tenantOf(ctx);
    const { cursor, ...query } = input;
    const key = queryKey([
      'content',
      tenantId,
      query.status,
      query.kind ?? '',
      query.search ?? '',
      query.sort,
      query.limit,
    ]);
    const byTitle = query.sort === 'title';
    const position = cursor
      ? this.cursors.decode(cursor, key, byTitle ? 'string' : 'instant')
      : null;
    const rows = await this.prisma.$transaction(async (tx) => {
      await assertTenantWide(tx, ctx, tenantId, 'content.read');
      return tx.contentItem.findMany({
        where: {
          AND: [
            { tenantId, status: query.status },
            query.kind ? { asset: { kind: query.kind } } : {},
            query.search
              ? {
                  OR: [
                    { title: { contains: query.search, mode: 'insensitive' } },
                    { asset: { fileName: { contains: query.search, mode: 'insensitive' } } },
                  ],
                }
              : {},
            position
              ? byTitle
                ? afterCursor('title', 'asc', position.value, position.id)
                : afterCursor('createdAt', 'desc', position.value, position.id)
              : {},
          ],
        },
        orderBy: byTitle
          ? [{ title: 'asc' }, { id: 'asc' }]
          : [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit + 1,
        select: SUMMARY_SELECT,
      });
    });
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    return {
      data: page.map(toSummary),
      page: {
        limit: query.limit,
        nextCursor:
          rows.length > query.limit && last
            ? this.cursors.encode(byTitle ? last.title : last.createdAt.toISOString(), last.id, key)
            : null,
      },
    };
  }

  async get(ctx: RequestContext, id: string): Promise<ContentItemView> {
    const tenantId = tenantOf(ctx);
    return this.prisma.$transaction(async (tx) => {
      await assertTenantWide(tx, ctx, tenantId, 'content.read');
      return this.view(tx, tenantId, id);
    });
  }

  async update(ctx: RequestContext, id: string, input: UpdateInput): Promise<ContentItemView> {
    const tenantId = tenantOf(ctx);
    const { version, ...patch } = input;
    return this.prisma.$transaction(async (tx) => {
      await assertTenantWide(tx, ctx, tenantId, 'content.manage');
      const current = await tx.contentItem.findFirst({ where: { id, tenantId } });
      if (!current) throw ApiException.notFound();
      if (current.version !== version) throw conflict();
      const before: Record<string, unknown> = {};
      const after: Record<string, unknown> = {};
      for (const k of ['title', 'description', 'language', 'durationMinutes'] as const) {
        if (patch[k] !== undefined && patch[k] !== current[k]) {
          // Free text is recorded as changed, never by value (as for lesson bodies).
          before[k] = k === 'description' ? '[set]' : current[k];
          after[k] = k === 'description' ? (patch[k] === null ? null : '[set]') : patch[k];
        }
      }
      if (Object.keys(after).length === 0) return this.view(tx, tenantId, id);
      const data: Prisma.ContentItemUpdateManyMutationInput = { version: { increment: 1 } };
      if ('title' in after) data.title = patch.title;
      if ('description' in after) data.description = patch.description || null;
      if ('language' in after) data.language = patch.language;
      if ('durationMinutes' in after) data.durationMinutes = patch.durationMinutes;
      const result = await tx.contentItem.updateMany({ where: { id, tenantId, version }, data });
      if (result.count === 0) throw conflict();
      await this.audit.record(tx, {
        actorUserId: ctx.userId,
        tenantId,
        action: 'content_item.updated',
        entityType: 'content_item',
        entityId: id,
        requestId: ctx.requestId,
        before,
        after,
      });
      return this.view(tx, tenantId, id);
    });
  }

  async setArchived(
    ctx: RequestContext,
    id: string,
    archived: boolean,
    reason: string,
  ): Promise<ContentItemView> {
    const tenantId = tenantOf(ctx);
    return this.prisma.$transaction(async (tx) => {
      // Serialises archive/restore per tenant; lesson saves hold the item's row FOR SHARE (course-content assertAsset), so
      // the UPDATE below waits for an attach in flight, and an attach after it sees the archive.
      await lockTenant(tx, tenantId);
      await assertTenantWide(tx, ctx, tenantId, 'content.manage');
      const current = await tx.contentItem.findFirst({
        where: { id, tenantId },
        select: { status: true },
      });
      if (!current) throw ApiException.notFound();
      const result = await tx.contentItem.updateMany({
        where: { id, tenantId, status: archived ? 'active' : 'archived' },
        data: archived
          ? {
              status: 'archived',
              archivedAt: new Date(),
              archivedReason: reason,
              archivedById: ctx.userId,
              version: { increment: 1 },
            }
          : {
              status: 'active',
              archivedAt: null,
              archivedReason: null,
              archivedById: null,
              version: { increment: 1 },
            },
      });
      if (result.count === 0) {
        throw new ApiException(409, 'INVALID_STATE', `This item is already ${current.status}`);
      }
      await this.audit.record(tx, {
        actorUserId: ctx.userId,
        tenantId,
        action: archived ? 'content_item.archived' : 'content_item.restored',
        entityType: 'content_item',
        entityId: id,
        requestId: ctx.requestId,
        reason,
        before: { status: current.status },
        after: { status: archived ? 'archived' : 'active' },
      });
      return this.view(tx, tenantId, id);
    });
  }

  private async view(tx: Tx, tenantId: string, id: string): Promise<ContentItemView> {
    const row = await tx.contentItem.findFirst({
      where: { id, tenantId },
      select: {
        ...SUMMARY_SELECT,
        description: true,
        version: true,
        archivedAt: true,
        archivedReason: true,
        createdById: true,
      },
    });
    if (!row) throw ApiException.notFound();
    const [creator, lessons] = await Promise.all([
      row.createdById
        ? tx.user.findUnique({ where: { id: row.createdById }, select: { displayName: true } })
        : null,
      tx.lesson.findMany({
        where: { tenantId, assetId: row.asset.id },
        select: {
          id: true,
          title: true,
          module: {
            select: {
              version: {
                select: {
                  versionNumber: true,
                  status: true,
                  course: { select: { id: true, title: true } },
                },
              },
            },
          },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: 200,
      }),
    ]);
    return {
      ...toSummary(row),
      description: row.description,
      version: row.version,
      archivedAt: row.archivedAt?.toISOString() ?? null,
      archivedReason: row.archivedReason,
      createdBy: creator,
      usage: lessons.map((l) => ({
        courseId: l.module.version.course.id,
        courseTitle: l.module.version.course.title,
        versionNumber: l.module.version.versionNumber,
        versionStatus: l.module.version.status,
        lessonId: l.id,
        lessonTitle: l.title,
      })),
    };
  }
}
