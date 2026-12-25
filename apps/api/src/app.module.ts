import { Module, type DynamicModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { PinoLogger } from 'nestjs-pino';
import type { DestinationStream } from 'pino';
import { AccessGuard } from './access/access.guard';
import { MeController } from './access/me.controller';
import { SupportSessionsController } from './access/support-sessions.controller';
import { SupportSessionsService } from './access/support-sessions.service';
import { SupportSweeper } from './access/support-sweeper';
import { RoleAssignmentsController } from './access/role-assignments.controller';
import { RoleAssignmentsService } from './access/role-assignments.service';
import { FirstAdminService } from './tenancy/first-admin.service';
import { MembershipsService } from './access/memberships.service';
import { CONTEXT_RESOLVER } from './access/request-context';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { PasswordLinksService } from './auth/password-links.service';
import { RateLimitService } from './auth/rate-limit.service';
import { SessionResolver } from './auth/session.resolver';
import { SessionsService } from './auth/sessions.service';
import { AuditLogController } from './audit/audit-log.controller';
import { AuditLogService } from './audit/audit-log.service';
import { AuditService } from './audit/audit.service';
import { SupportViewInterceptor } from './audit/support-view.interceptor';
import { CURSORS, Cursors } from './common/pagination/keyset';
import { AllExceptionsFilter } from './common/errors/all-exceptions.filter';
import { APP_CONFIG, type AppConfig } from './config/env';
import { EMAIL_PROVIDER, EmailJobs } from './email/email-jobs';
import { createEmailProvider } from './email/email.provider';
import { CategoriesController, TagsController } from './catalog/catalog.controller';
import { CatalogItemsService } from './catalog/catalog-items.service';
import { ContentLibraryController } from './content/content-library.controller';
import { ContentLibraryService } from './content/content-library.service';
import { CatalogCoursesController } from './catalog/catalog-courses.controller';
import { CatalogCoursesService } from './catalog/catalog-courses.service';
import { CourseContentController } from './courses/course-content.controller';
import { CourseContentService } from './courses/course-content.service';
import { CoursePublishingService } from './courses/course-publishing.service';
import { CoursesController } from './courses/courses.controller';
import { CoursesService } from './courses/courses.service';
import { GroupsController } from './groups/groups.controller';
import { GroupsService } from './groups/groups.service';
import { HealthController } from './health/health.controller';
import {
  InvitationsController,
  MyInvitationsController,
} from './invitations/invitations.controller';
import { InvitationsService } from './invitations/invitations.service';
import { AssetsController } from './assets/assets.controller';
import { AssetsService } from './assets/assets.service';
import { MalwareScanner, NoMalwareScanner } from './storage/malware-scanner';
import { StorageService, createStorageService } from './storage/storage.service';
import { MockVideoProvider, VideoProvider } from './storage/video.provider';
import { JobRegistry } from './jobs/job-handlers';
import { JobWorker } from './jobs/job-worker';
import { JobsService } from './jobs/jobs.service';
import { loggingModule } from './logging/logging.module';
import {
  JobRolesController,
  PeopleController,
  TenantSettingsController,
} from './people/people.controller';
import { JobRolesService } from './people/job-roles.service';
import { PeopleService } from './people/people.service';
import { TenantSettingsService } from './people/tenant-settings.service';
import { BrandingController } from './tenancy/branding.controller';
import { BrandingService } from './tenancy/branding.service';
import { PublicSitesController } from './tenancy/public-sites.controller';
import { PrismaService } from './prisma/prisma.service';
import { BranchesController } from './tenancy/branches.controller';
import { BranchesService } from './tenancy/branches.service';
import { PlatformTenantsController } from './tenancy/platform-tenants.controller';
import { TenantsService } from './tenancy/tenants.service';
import { UsersService } from './users/users.service';

export type AppModuleOptions = {
  /** Where logs go (tests capture them); stdout when omitted. */
  logStream?: DestinationStream;
};

/**
 * Root module. Configuration is validated before this runs and injected as `APP_CONFIG`. Bounded-context modules
 * (tenancy, auth, people, access…) are added here slice by slice (Phase 2+).
 */
@Module({})
export class AppModule {
  static forRoot(config: AppConfig, options: AppModuleOptions = {}): DynamicModule {
    return {
      module: AppModule,
      global: true,
      imports: [loggingModule(config, options.logStream)],
      controllers: [
        HealthController,
        AuthController,
        MeController,
        RoleAssignmentsController,
        SupportSessionsController,
        PlatformTenantsController,
        BranchesController,
        GroupsController,
        CategoriesController,
        ContentLibraryController,
        TagsController,
        CatalogCoursesController,
        BrandingController,
        PublicSitesController,
        CoursesController,
        CourseContentController,
        PeopleController,
        JobRolesController,
        TenantSettingsController,
        AuditLogController,
        InvitationsController,
        MyInvitationsController,
        AssetsController,
      ],
      providers: [
        { provide: APP_CONFIG, useValue: config },
        // Who is calling: the session cookie (D-010). Tests replace this with `overrideProvider`.
        SessionsService,
        MembershipsService,
        RoleAssignmentsService,
        SupportSessionsService,
        SupportSweeper,
        FirstAdminService,
        { provide: CONTEXT_RESOLVER, useClass: SessionResolver },
        RateLimitService,
        AuthService,
        PasswordLinksService,
        UsersService,
        { provide: CURSORS, useValue: new Cursors(config.cursorSecret) },
        PrismaService,
        AuditService,
        TenantsService,
        BranchesService,
        GroupsService,
        CatalogItemsService,
        ContentLibraryService,
        CatalogCoursesService,
        BrandingService,
        CoursesService,
        CourseContentService,
        CoursePublishingService,
        PeopleService,
        JobRolesService,
        TenantSettingsService,
        AuditLogService,
        InvitationsService,
        // Background jobs and email (D-040, D-081).
        { provide: JobRegistry, useValue: new JobRegistry() },
        JobsService,
        JobWorker,
        {
          provide: EMAIL_PROVIDER,
          inject: [PinoLogger],
          useFactory: (logger: PinoLogger) => createEmailProvider(config, logger),
        },
        EmailJobs,
        // Files (D-131–D-135): storage, video provider (D-006 mock), malware-scan hook (D-134).
        { provide: StorageService, useValue: createStorageService(config) },
        {
          provide: VideoProvider,
          inject: [StorageService],
          useFactory: (storage: StorageService) => new MockVideoProvider(storage),
        },
        { provide: MalwareScanner, useClass: NoMalwareScanner },
        AssetsService,
        // Deny by default: every route must be @Public() or name its permission.
        { provide: APP_GUARD, useClass: AccessGuard },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
        // D-099: support sessions' reads of one record are audited with the record resolved in the tenant.
        { provide: APP_INTERCEPTOR, useClass: SupportViewInterceptor },
      ],
      exports: [
        APP_CONFIG,
        PrismaService,
        AuditService,
        JobsService,
        EmailJobs,
        UsersService,
        MembershipsService,
      ],
    };
  }
}
