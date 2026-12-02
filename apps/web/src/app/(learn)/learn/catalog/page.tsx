import type { Metadata } from 'next';
import { DemoBadge } from '@/components/demo-badge';
import { PageHeader } from '@/components/page-header';
import { PermissionDenied } from '@/components/permission-denied';
import { CatalogBrowser } from '@/features/catalog/catalog-browser';
import { catalogFiltersFrom, catalogQueryFrom } from '@/features/catalog/catalog-query';
import { CourseCatalog } from '@/features/catalog/course-catalog';
import { getCatalog } from '@/lib/api/catalog';
import { readCatalogCourses, readCatalogFilters } from '@/lib/api/catalog-courses-server';
import { getSession } from '@/lib/api/session';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();

export const metadata: Metadata = { title: t.courseCatalog.title };

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * The course catalog (UI spec #3; Slice 3.7b; D-143): the courses the organisation shows to everyone, searched and
 * filtered on the server. Demo sessions and the seeded demo tenants keep the sample catalog (D-110).
 */
export default async function CatalogPage({ searchParams }: Props) {
  const session = await getSession();
  if (session.demoContent) return <DemoCatalog />;
  if (!session.permissions.includes('catalog.browse'))
    return <PermissionDenied headingLevel="h1" />;
  const filters = catalogFiltersFrom(await searchParams);
  const [page, options] = await Promise.all([
    readCatalogCourses(catalogQueryFrom(filters)),
    readCatalogFilters(),
  ]);
  if (!page.ok && page.status === 403) return <PermissionDenied headingLevel="h1" />;
  return (
    <>
      <PageHeader title={t.courseCatalog.title} description={t.courseCatalog.description} />
      <CourseCatalog
        initial={page}
        filters={filters}
        // Without the options the menus are left out; search and the fixed filters still work.
        options={options.ok ? options.data : { categories: [], tags: [] }}
      />
    </>
  );
}

/** The Phase 1 sample catalog (D-110), unchanged. */
async function DemoCatalog() {
  const catalog = await getCatalog();
  if (!catalog.ok) return <PermissionDenied headingLevel="h1" />;
  return (
    <>
      <PageHeader
        title={t.catalog.title}
        description={t.catalog.description}
        meta={<DemoBadge />}
      />
      <CatalogBrowser
        courses={catalog.data.courses.map(({ modules: _modules, enrollment, ...course }) => ({
          ...course,
          enrollment,
          href: `/learn/catalog/${course.id}`,
        }))}
      />
    </>
  );
}
