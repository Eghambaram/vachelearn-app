import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { BrandThemeStyle } from '@/components/shell/brand-theme';
import { SiteChrome } from '@/features/tenant-site/site-chrome';
import { getPublicSite } from '@/lib/api/catalog';
import { getPublicTheme } from '@/lib/api/public-site-server';

// The demo content flag (D-110) is read at request time, so one build serves both states.
export const dynamic = 'force-dynamic';

type Props = { children: ReactNode; params: Promise<{ slug: string }> };

/**
 * Public tenant site (D-111): seeded demo tenants only, while demo content is on; anything else is a 404. When the
 * organisation has saved a colour, the site uses it (D-152, with D-151's contrast rules) instead of the sample accent.
 */
export default async function TenantSiteLayout({ children, params }: Props) {
  const { slug } = await params;
  const found = getPublicSite(slug);
  if (!found) notFound();
  const theme = await getPublicTheme(slug);
  const site = theme
    ? {
        ...found.site,
        accent: 'var(--vl-color-primary)',
        accentHover: 'var(--vl-color-primary-hover)',
      }
    : found.site;
  return (
    <>
      <BrandThemeStyle theme={theme} />
      <SiteChrome site={site}>{children}</SiteChrome>
    </>
  );
}
