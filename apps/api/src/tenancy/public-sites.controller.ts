import { Controller, Get, Header, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PublicBrandingView } from '@vachelearn/contracts';
import { Public } from '../access/access.guard';
import { ApiZodResponse } from '../common/openapi/zod-openapi';
import { BrandingService } from './branding.service';

/**
 * What a tenant's public pages may show without a session (D-152). The slug only names which public site is asked
 * for: it never becomes a tenant context, and nothing here reads or writes anything else of the tenant. Only an active
 * tenant with its public catalog switched on (D-031) answers; unknown, suspended, archived or not public all read as
 * the same 404, so the route says nothing about which tenants exist.
 */
@ApiTags('public')
@Controller('public/sites')
@Public()
export class PublicSitesController {
  constructor(private readonly branding: BrandingService) {}

  @Get(':slug/branding')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiZodResponse(200, PublicBrandingView)
  publicBranding(@Param('slug') slug: string): Promise<PublicBrandingView> {
    return this.branding.publicView(slug);
  }
}
