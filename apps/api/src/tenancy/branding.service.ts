import { Injectable } from '@nestjs/common';
import {
  BRAND_MIN_CONTRAST,
  contrastRatio,
  displayRatio,
  suggestBrandColor,
  type BrandingView,
  type PublicBrandingView,
  TenantSlug,
  type UpdateBrandingBody,
} from '@vachelearn/contracts';
import type { z } from 'zod';
import { liveReach, reachFor } from '../access/reach';
import type { RequestContext } from '../access/request-context';
import { AuditService, changedFields, type Tx } from '../audit/audit.service';
import { ApiException } from '../common/errors/api-exception';
import { isUniqueViolation } from '../prisma/errors';
import { PrismaService } from '../prisma/prisma.service';
import { conflict } from './tenants.service';

/*
 * Tenant branding (Slice 3.8; D-146–D-149): the caller's own tenant's logo and primary colour. Every member reads it
 * (`branding.read`, D-148); a Tenant Admin changes it (`branding.update`, checked live), with a version and an audit
 * event. No row means VacheLearn's own colour and no logo; the first change creates the row as version 2.
 */

const SELECT = {
  primaryColor: true,
  logoAssetId: true,
  version: true,
  updatedAt: true,
  logo: { select: { id: true, fileName: true, contentType: true } },
} as const;

type Row = {
  primaryColor: string | null;
  logoAssetId: string | null;
  version: number;
  updatedAt: Date;
  logo: { id: string; fileName: string; contentType: string } | null;
};

/** The uploader's file name is for editors only (security review 3.8a): members see that there is a logo. */
function toView(row: Row | null, editor: boolean): BrandingView {
  return {
    primaryColor: row?.primaryColor ?? null,
    logo: row?.logo
      ? {
          assetId: row.logo.id,
          fileName: editor ? row.logo.fileName : null,
          contentType: row.logo.contentType,
        }
      : null,
    version: row?.version ?? 1,
    updatedAt: row?.updatedAt.toISOString() ?? null,
  };
}

const canEdit = (ctx: RequestContext) => reachFor(ctx, 'branding.update')?.kind === 'tenant';

function tenantOf(ctx: RequestContext) {
  if (!ctx.tenant) throw ApiException.notFound();
  return ctx.tenant.tenantId;
}

const field = (name: string, code: string, message: string) =>
  ApiException.validation([{ field: name, code, message }]);

/** D-146: 4.5:1 against white, or a 422 that names the ratio and the nearest darker shade that passes. */
function assertContrast(color: string) {
  const ratio = contrastRatio(color, '#ffffff');
  if (ratio >= BRAND_MIN_CONTRAST) return;
  throw field(
    'primaryColor',
    'low_contrast',
    `This colour has a contrast of ${displayRatio(ratio).toFixed(2)}:1 with white; it needs ${BRAND_MIN_CONTRAST}:1. ` +
      `Try ${suggestBrandColor(color)}.`,
  );
}

/** D-149: a ready `tenant_logo` image of this tenant; anything else reads as unknown (422, never 403). */
async function assertLogo(tx: Tx, tenantId: string, assetId: string) {
  const asset = await tx.asset.findFirst({
    where: { id: assetId, tenantId, kind: 'image', purpose: 'tenant_logo' },
    select: { status: true },
  });
  if (!asset) throw field('logoAssetId', 'not_found', 'Upload the logo again');
  if (asset.status !== 'ready')
    throw field('logoAssetId', 'not_ready', 'This image is not ready yet');
}

@Injectable()
export class BrandingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * D-152: the colour for a tenant's public pages, by slug and without a session. Only an active tenant with its
   * public catalog on answers; anything else (malformed, unknown, suspended, archived, not public) is the same 404.
   */
  async publicView(slug: string): Promise<PublicBrandingView> {
    if (!TenantSlug.safeParse(slug).success) throw ApiException.notFound();
    const tenant = await this.prisma.tenant.findFirst({
      where: { slug, status: 'active', settings: { publicCatalogEnabled: true } },
      select: { branding: { select: { primaryColor: true } } },
    });
    if (!tenant) throw ApiException.notFound();
    return { primaryColor: tenant.branding?.primaryColor ?? null };
  }
  async get(ctx: RequestContext): Promise<BrandingView> {
    const row = await this.prisma.tenantBranding.findUnique({
      where: { tenantId: tenantOf(ctx) },
      select: SELECT,
    });
    return toView(row, canEdit(ctx));
  }

  async update(
    ctx: RequestContext,
    input: z.output<typeof UpdateBrandingBody>,
  ): Promise<BrandingView> {
    const tenantId = tenantOf(ctx);
    const { version, ...patch } = input;
    if (patch.primaryColor) assertContrast(patch.primaryColor);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const reach = await liveReach(tx, ctx, tenantId, 'branding.update');
        if (reach.kind !== 'tenant') throw new ApiException(403, 'FORBIDDEN', 'Forbidden');
        const current = await tx.tenantBranding.findUnique({ where: { tenantId }, select: SELECT });
        if ((current?.version ?? 1) !== version) throw conflict();
        if (patch.logoAssetId && patch.logoAssetId !== current?.logoAssetId) {
          await assertLogo(tx, tenantId, patch.logoAssetId);
        }
        const base = {
          primaryColor: current?.primaryColor ?? null,
          logoAssetId: current?.logoAssetId ?? null,
        };
        const diff = changedFields(base, patch);
        // Nothing changes: nothing is written (no unaudited version bump; security review 3.8a).
        if (!diff.changed) return toView(current, canEdit(ctx));
        if (current) {
          const result = await tx.tenantBranding.updateMany({
            where: { tenantId, version },
            data: { ...patch, version: { increment: 1 }, updatedById: ctx.userId },
          });
          if (result.count === 0) throw conflict();
        } else {
          await tx.tenantBranding.create({
            data: { tenantId, ...base, ...patch, version: 2, updatedById: ctx.userId },
          });
        }
        {
          await this.audit.record(tx, {
            actorUserId: ctx.userId,
            tenantId,
            action: 'branding.updated',
            entityType: 'tenant',
            entityId: tenantId,
            requestId: ctx.requestId,
            before: diff.before,
            after: diff.after,
          });
        }
        return toView(
          await tx.tenantBranding.findUniqueOrThrow({ where: { tenantId }, select: SELECT }),
          true,
        );
      });
    } catch (err) {
      // Two first changes at once: one creates the row, the other read "no row" and is stale.
      if (isUniqueViolation(err, 'tenant_brandings_pkey')) throw conflict();
      throw err;
    }
  }
}
