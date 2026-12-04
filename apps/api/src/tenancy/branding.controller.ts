import { Body, Controller, Get, HttpCode, Patch, Post, Req, Res } from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { AssetView, BrandingView, UpdateBrandingBody } from '@vachelearn/contracts';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { AcceptsFileUpload, RequireTenantPermission } from '../access/access.guard';
import { Ctx, type RequestContext } from '../access/request-context';
import { AssetsService } from '../assets/assets.service';
import { ApiZodBody, ApiZodResponse } from '../common/openapi/zod-openapi';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import { BrandingService } from './branding.service';

/**
 * The caller's own tenant's branding (Slice 3.8; D-146–D-149). No tenant id in any route, query or body: it is the
 * session's. Reading is every member's (`branding.read`); changing and uploading a logo are Tenant Admins'.
 */
@ApiTags('branding')
@Controller('tenant/branding')
export class BrandingController {
  constructor(
    private readonly branding: BrandingService,
    private readonly assets: AssetsService,
  ) {}

  @Get()
  @RequireTenantPermission('branding.read')
  @ApiZodResponse(200, BrandingView)
  get(@Ctx() ctx: RequestContext) {
    return this.branding.get(ctx);
  }

  @Patch()
  @RequireTenantPermission('branding.update')
  @ApiZodBody(UpdateBrandingBody)
  @ApiZodResponse(200, BrandingView)
  update(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(UpdateBrandingBody)) body: z.output<typeof UpdateBrandingBody>,
  ) {
    return this.branding.update(ctx, body);
  }

  /** Uploads a logo image (PNG, JPEG or WebP, 5 MB; D-132) with purpose `tenant_logo` (D-149); save it with PATCH. */
  @Post('logo')
  @HttpCode(201)
  @RequireTenantPermission('branding.update')
  @AcceptsFileUpload()
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiZodResponse(201, AssetView)
  uploadLogo(@Ctx() ctx: RequestContext, @Req() req: Request) {
    return this.assets.uploadLogo(ctx, req);
  }

  /**
   * Redirects to a 5-minute signed link for the current logo (D-135, D-148), for `<img src>`: every load is authorized
   * again. The link is a secret while it lives: never logged.
   */
  @Get('logo')
  @RequireTenantPermission('branding.read')
  async logo(@Ctx() ctx: RequestContext, @Res() res: Response) {
    const { url } = await this.assets.logoAccess(ctx);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.redirect(302, url);
  }
}
