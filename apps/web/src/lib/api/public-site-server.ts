import { brandTheme, PublicBrandingView, type BrandTheme } from '@vachelearn/contracts';
import { resolveApiInternalUrl } from '@/lib/auth/api-internal-url';

/*
 * The organisation colour for a tenant's public pages (D-152), read server to server without a session. Anything
 * other than a valid answer (404, no answer, a shape that does not match the contract) means VacheLearn's own colours:
 * the public page still renders.
 */
export async function getPublicTheme(slug: string): Promise<BrandTheme | null> {
  try {
    const res = await fetch(
      `${resolveApiInternalUrl(process.env.VL_API_INTERNAL_URL)}/api/v1/public/sites/${encodeURIComponent(slug)}/branding`,
      { cache: 'no-store', signal: AbortSignal.timeout(2_000) },
    );
    if (!res.ok) return null;
    const parsed = PublicBrandingView.safeParse(await res.json());
    return parsed.success ? brandTheme(parsed.data.primaryColor) : null;
  } catch {
    return null;
  }
}
