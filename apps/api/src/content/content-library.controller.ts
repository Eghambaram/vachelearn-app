import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  ContentItemLifecycleBody,
  ContentItemListPage,
  ContentItemListQuery,
  ContentItemView,
  UpdateContentItemBody,
} from '@vachelearn/contracts';
import type { z } from 'zod';
import { RequireTenantPermission } from '../access/access.guard';
import { Ctx, type RequestContext } from '../access/request-context';
import { ApiZodBody, ApiZodResponse } from '../common/openapi/zod-openapi';
import { UuidParamPipe } from '../common/validation/uuid-param.pipe';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import { ContentLibraryService } from './content-library.service';

type Lifecycle = z.output<typeof ContentItemLifecycleBody>;

/** Content library (Slice 3.9a, D-158). Files are uploaded with `POST /assets`; no tenant id in any route or body. */
@ApiTags('content')
@Controller('content-items')
export class ContentLibraryController {
  constructor(private readonly library: ContentLibraryService) {}

  @Get()
  @RequireTenantPermission('content.read')
  @ApiZodResponse(200, ContentItemListPage)
  list(
    @Ctx() ctx: RequestContext,
    @Query(new ZodValidationPipe(ContentItemListQuery))
    query: z.output<typeof ContentItemListQuery>,
  ) {
    return this.library.list(ctx, query);
  }

  @Get(':id')
  @RequireTenantPermission('content.read')
  @ApiZodResponse(200, ContentItemView)
  get(@Ctx() ctx: RequestContext, @Param('id', UuidParamPipe) id: string) {
    return this.library.get(ctx, id);
  }

  @Patch(':id')
  @RequireTenantPermission('content.manage')
  @ApiZodBody(UpdateContentItemBody)
  @ApiZodResponse(200, ContentItemView)
  update(
    @Ctx() ctx: RequestContext,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(UpdateContentItemBody))
    body: z.output<typeof UpdateContentItemBody>,
  ) {
    return this.library.update(ctx, id, body);
  }

  @Post(':id/archive')
  @HttpCode(200)
  @RequireTenantPermission('content.manage')
  @ApiZodBody(ContentItemLifecycleBody)
  @ApiZodResponse(200, ContentItemView)
  archive(
    @Ctx() ctx: RequestContext,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(ContentItemLifecycleBody)) body: Lifecycle,
  ) {
    return this.library.setArchived(ctx, id, true, body.reason);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @RequireTenantPermission('content.manage')
  @ApiZodBody(ContentItemLifecycleBody)
  @ApiZodResponse(200, ContentItemView)
  restore(
    @Ctx() ctx: RequestContext,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(ContentItemLifecycleBody)) body: Lifecycle,
  ) {
    return this.library.setArchived(ctx, id, false, body.reason);
  }
}
