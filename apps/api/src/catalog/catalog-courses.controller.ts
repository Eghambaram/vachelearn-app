import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CatalogCourseDetail,
  CatalogCoursePage,
  CatalogCourseQuery,
  CatalogFilterOptions,
} from '@vachelearn/contracts';
import type { Response } from 'express';
import type { z } from 'zod';
import { RequireTenantPermission } from '../access/access.guard';
import { Ctx, type RequestContext } from '../access/request-context';
import { ApiZodResponse } from '../common/openapi/zod-openapi';
import { UuidParamPipe } from '../common/validation/uuid-param.pipe';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import { CatalogCoursesService } from './catalog-courses.service';

/**
 * The tenant course catalog (Slice 3.7; D-143–D-145): the current published version of active courses shown in the
 * catalog, the same for every `catalog.browse` holder. No tenant id in any route; anything not visible is 404.
 */
@ApiTags('catalog')
@Controller('catalog/courses')
export class CatalogCoursesController {
  constructor(private readonly catalog: CatalogCoursesService) {}

  @Get()
  @RequireTenantPermission('catalog.browse')
  @ApiZodResponse(200, CatalogCoursePage)
  list(
    @Ctx() ctx: RequestContext,
    @Query(new ZodValidationPipe(CatalogCourseQuery)) query: z.output<typeof CatalogCourseQuery>,
  ) {
    return this.catalog.list(ctx, query);
  }

  /** Declared before `:id`, so "filters" is never read as a course id. */
  @Get('filters')
  @RequireTenantPermission('catalog.browse')
  @ApiZodResponse(200, CatalogFilterOptions)
  filters(@Ctx() ctx: RequestContext) {
    return this.catalog.filters(ctx);
  }

  @Get(':id')
  @RequireTenantPermission('catalog.browse')
  @ApiZodResponse(200, CatalogCourseDetail)
  detail(@Ctx() ctx: RequestContext, @Param('id', UuidParamPipe) id: string) {
    return this.catalog.detail(ctx, id);
  }

  /**
   * Redirects to a 5-minute signed link for the course's cover (D-135, D-145): what `<img src>` uses, so every load is
   * authorized again. The link is a secret while it lives: never logged.
   */
  @Get(':id/cover')
  @RequireTenantPermission('catalog.browse')
  async cover(
    @Ctx() ctx: RequestContext,
    @Param('id', UuidParamPipe) id: string,
    @Res() res: Response,
  ) {
    const { url } = await this.catalog.cover(ctx, id);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.redirect(302, url);
  }
}
