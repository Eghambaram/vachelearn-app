import { CatalogDuration, CourseLanguage, CourseLevel, DeliveryMode } from '@vachelearn/contracts';
import type { CatalogQuery } from '@/lib/api/catalog-courses';

/*
 * The catalog's filters as the address bar holds them (Slice 3.7b), shared by the page (server) and the list (client).
 */

export const ANY = 'any';

/** The filters as the address bar holds them. Values the API would refuse are dropped by `catalogQueryFrom`. */
export type CatalogFilters = {
  q: string;
  categoryId: string;
  tagId: string;
  level: string;
  deliveryMode: string;
  language: string;
  duration: string;
  sort: 'title' | 'newest';
};

export const NO_CATALOG_FILTERS: CatalogFilters = {
  q: '',
  categoryId: ANY,
  tagId: ANY,
  level: ANY,
  deliveryMode: ANY,
  language: ANY,
  duration: ANY,
  sort: 'title',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined);
const oneOf = <T extends string>(options: readonly T[], v: string | undefined) =>
  v !== undefined && (options as readonly string[]).includes(v) ? (v as T) : undefined;

/**
 * Reads the filters from the address bar, keeping only values the API accepts — a hand-edited link shows the whole
 * catalog instead of an error.
 */
export function catalogFiltersFrom(params: Record<string, string | string[] | undefined>) {
  const q = one(params.q)?.trim().slice(0, 100) ?? '';
  const uuid = (v: string | undefined) => (v && UUID.test(v) ? v : ANY);
  return {
    q,
    categoryId: uuid(one(params.categoryId)),
    tagId: uuid(one(params.tagId)),
    level: oneOf(CourseLevel.options, one(params.level)) ?? ANY,
    deliveryMode: oneOf(DeliveryMode.options, one(params.deliveryMode)) ?? ANY,
    language: oneOf(CourseLanguage.options, one(params.language)) ?? ANY,
    duration: oneOf(CatalogDuration.options, one(params.duration)) ?? ANY,
    sort: one(params.sort) === 'newest' ? 'newest' : 'title',
  } satisfies CatalogFilters;
}

/** The API query for the filters (`any` and the default sort left out). */
export function catalogQueryFrom(f: CatalogFilters): CatalogQuery {
  const pick = (v: string) => (v === ANY || v === '' ? undefined : v);
  return {
    q: pick(f.q.trim()),
    categoryId: pick(f.categoryId),
    tagId: pick(f.tagId),
    level: pick(f.level) as CatalogQuery['level'],
    deliveryMode: pick(f.deliveryMode) as CatalogQuery['deliveryMode'],
    language: pick(f.language) as CatalogQuery['language'],
    duration: pick(f.duration) as CatalogQuery['duration'],
    sort: f.sort === 'newest' ? 'newest' : undefined,
  };
}

/** The catalog address for the filters: only allowlisted keys, so a link built from it never carries anything else. */
export function catalogAddress(pathname: string, f: CatalogFilters) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(catalogQueryFrom(f))) {
    if (value !== undefined) params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `${pathname}?${text}` : pathname;
}
