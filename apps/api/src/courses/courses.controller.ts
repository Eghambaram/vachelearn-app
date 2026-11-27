import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CourseAdminListPage,
  CourseAdminListQuery,
  CourseAdminView,
  CourseLifecycleBody,
  CourseVersionListPage,
  CourseVersionListQuery,
  CreateCourseBody,
  DiscardDraftQuery,
  PublishCheckView,
  PublishVersionBody,
  UpdateCourseDraftBody,
} from '@vachelearn/contracts';
import type { z } from 'zod';
import { RequireTenantPermission } from '../access/access.guard';
import { Ctx, type RequestContext } from '../access/request-context';
import { ApiZodBody, ApiZodResponse } from '../common/openapi/zod-openapi';
import { UuidParamPipe } from '../common/validation/uuid-param.pipe';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import { CoursePublishingService } from './course-publishing.service';
import { CoursesService } from './courses.service';

type Lifecycle = z.output<typeof CourseLifecycleBody>;

/** Courses of the caller's own tenant and their drafts (spec §6, D-127–D-130). No tenant id in any route or body. */
@ApiTags('courses')
@Controller('courses')
export class CoursesController {
  constructor(
    private readonly courses: CoursesService,
    private readonly publishing: CoursePublishingService,
  ) {}

  @Get()
  @RequireTenantPermission('course.read')
  @ApiZodResponse(200, CourseAdminListPage)
  list(
    @Ctx() ctx: RequestContext,
    @Query(new ZodValidationPipe(CourseAdminListQuery))
    query: z.output<typeof CourseAdminListQuery>,
  ) {
    return this.courses.list(ctx, query);
  }

  @Get(':id')
  @RequireTenantPermission('course.read')
  @ApiZodResponse(200, CourseAdminView)
  get(@Ctx() ctx: RequestContext, @Param('id', UuidParamPipe) id: string) {
    return this.courses.get(ctx, id);
  }

  @Post()
  @RequireTenantPermission('course.create')
  @ApiZodBody(CreateCourseBody)
  @ApiZodResponse(201, CourseAdminView)
  create(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(CreateCourseBody)) body: z.output<typeof CreateCourseBody>,
  ) {
    return this.courses.create(ctx, body);
  }

  @Patch(':id/draft')
  @RequireTenantPermission('course.update')
  @ApiZodBody(UpdateCourseDraftBody)
  @ApiZodResponse(200, CourseAdminView)
  updateDraft(
    @Ctx() ctx: RequestContext,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(UpdateCourseDraftBody))
    body: z.output<typeof UpdateCourseDraftBody>,
  ) {
    return this.courses.updateDraft(ctx, id, body);
  }

  // ── Publishing, versions, archive (3.6; D-140–D-142) ──────────────────────────────────────────────────────────────

  @Get(':id/publish-check')
  @RequireTenantPermission('course.read')
  @ApiZodResponse(200, PublishCheckView)
  publishCheck(@Ctx() ctx: RequestContext, @Param('id', UuidParamPipe) id: string) {
    return this.publishing.check(ctx, id);
  }

  @Get(':id/versions')
  @RequireTenantPermission('course.read')
  @ApiZodResponse(200, CourseVersionListPage)
  versions(
    @Ctx() ctx: RequestContext,
    @Param('id', UuidParamPipe) id: string,
    @Query(new ZodValidationPipe(CourseVersionListQuery))
    query: z.output<typeof CourseVersionListQuery>,
  ) {
    return this.publishing.versions(ctx, id, query);
  }

  @Post(':id/versions/:versionId/publish')
  @HttpCode(200)
  @RequireTenantPermission('course.publish')
  @ApiZodBody(PublishVersionBody)
  @ApiZodResponse(200, CourseAdminView)
  publish(
    @Ctx() ctx: RequestContext,
    @Param('id', UuidParamPipe) id: string,
    @Param('versionId', UuidParamPipe) versionId: string,
    @Body(new ZodValidationPipe(PublishVersionBody)) body: z.output<typeof PublishVersionBody>,
  ) {
    return this.publishing.publish(ctx, id, versionId, body);
  }

  /** "Edit course": a new draft copied from the current published version (D-141). */
  @Post(':id/draft')
  @RequireTenantPermission('course.update')
  @ApiZodResponse(201, CourseAdminView)
  startDraft(@Ctx() ctx: RequestContext, @Param('id', UuidParamPipe) id: string) {
    return this.publishing.startDraft(ctx, id);
  }

  /** "Discard changes": only when a published version exists (D-141). */
  @Delete(':id/draft')
  @RequireTenantPermission('course.update')
  @ApiZodResponse(200, CourseAdminView)
  discardDraft(
    @Ctx() ctx: RequestContext,
    @Param('id', UuidParamPipe) id: string,
    @Query(new ZodValidationPipe(DiscardDraftQuery)) query: z.output<typeof DiscardDraftQuery>,
  ) {
    return this.publishing.discardDraft(ctx, id, query.version);
  }

  @Post(':id/archive')
  @HttpCode(200)
  @RequireTenantPermission('course.archive')
  @ApiZodBody(CourseLifecycleBody)
  @ApiZodResponse(200, CourseAdminView)
  archive(
    @Ctx() ctx: RequestContext,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(CourseLifecycleBody)) body: Lifecycle,
  ) {
    return this.publishing.archive(ctx, id, body);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @RequireTenantPermission('course.archive')
  @ApiZodBody(CourseLifecycleBody)
  @ApiZodResponse(200, CourseAdminView)
  restore(
    @Ctx() ctx: RequestContext,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(CourseLifecycleBody)) body: Lifecycle,
  ) {
    return this.publishing.restore(ctx, id, body);
  }
}
