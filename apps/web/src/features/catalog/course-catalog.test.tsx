import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  CatalogCourseCard,
  CatalogCourseDetail,
  CatalogCoursePage,
} from '@vachelearn/contracts';
import { CatalogCourseDetailView } from './catalog-course-detail';
import { NO_CATALOG_FILTERS, catalogFiltersFrom, catalogQueryFrom } from './catalog-query';
import { CourseCatalog } from './course-catalog';

const refresh = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh, replace, push: vi.fn() }),
  usePathname: () => '/learn/catalog',
}));

const ID = (n: number) => `0190f0a0-0000-7000-8000-${String(n).padStart(12, '0')}`;

const card = (n: number, over: Partial<CatalogCourseCard> = {}): CatalogCourseCard => ({
  id: ID(n),
  title: `Course ${n} (Demo)`,
  summary: `Summary ${n}`,
  category: { id: ID(90), name: 'Safety' },
  level: 'beginner',
  deliveryMode: 'online',
  language: 'en',
  durationMinutes: 45,
  hasCover: false,
  publishedAt: '2026-12-01T06:00:00.000Z',
  ...over,
});
const page = (rows: CatalogCourseCard[], nextCursor: string | null = null) => ({
  ok: true as const,
  data: { data: rows, page: { nextCursor, limit: 25 } } satisfies CatalogCoursePage,
});
const OPTIONS = {
  categories: [{ id: ID(90), name: 'Safety' }],
  tags: [{ id: ID(91), name: 'Energy' }],
};

function api(routes: [string, { status: number; body?: unknown }][]) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const path = url.replace('/api/v1', '');
      calls.push(path);
      const route = routes.find(([prefix]) => path.startsWith(prefix))?.[1] ?? { status: 500 };
      return new Response(route.body === undefined ? null : JSON.stringify(route.body), {
        status: route.status,
      });
    }),
  );
  return calls;
}

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => undefined;
  Element.prototype.scrollIntoView ??= () => undefined;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  refresh.mockReset();
  replace.mockReset();
});

describe('catalog filters from the address bar', () => {
  it('keeps only values the API accepts, so a hand-edited link shows the catalog instead of an error', () => {
    expect(
      catalogFiltersFrom({
        q: '  crane  ',
        categoryId: ID(1),
        tagId: 'not-a-uuid',
        level: 'expert',
        deliveryMode: 'online',
        language: ['en', 'hi'],
        duration: 'max60',
        sort: 'newest',
        tenantId: ID(2),
      }),
    ).toEqual({
      ...NO_CATALOG_FILTERS,
      q: 'crane',
      categoryId: ID(1),
      deliveryMode: 'online',
      duration: 'max60',
      sort: 'newest',
    });
    expect(catalogFiltersFrom({ q: 'x'.repeat(150) }).q).toHaveLength(100);
  });

  it('turns the filters into the API query, leaving out "any" and the default sort', () => {
    expect(catalogQueryFrom(NO_CATALOG_FILTERS)).toEqual({
      q: undefined,
      categoryId: undefined,
      tagId: undefined,
      level: undefined,
      deliveryMode: undefined,
      language: undefined,
      duration: undefined,
      sort: undefined,
    });
    expect(
      catalogQueryFrom({ ...NO_CATALOG_FILTERS, q: ' lock ', level: 'advanced', sort: 'newest' }),
    ).toMatchObject({ q: 'lock', level: 'advanced', sort: 'newest' });
  });
});

describe('CourseCatalog', () => {
  it('shows each course as one link with its facts, and the count', () => {
    render(
      <CourseCatalog
        initial={page([card(1), card(2, { hasCover: true, durationMinutes: null, level: null })])}
        filters={NO_CATALOG_FILTERS}
        options={OPTIONS}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('2 courses.');
    const first = screen.getByRole('link', { name: 'Course 1 (Demo)' });
    expect(first).toHaveAttribute('href', `/learn/catalog/${ID(1)}`);
    const items = screen.getAllByRole('listitem').filter((li) => li.querySelector('h2'));
    expect(within(items[0]!).getByText('45 min')).toBeInTheDocument();
    expect(within(items[1]!).getByText('Duration not set')).toBeInTheDocument();
    // The cover is decorative and loads through the catalog's cover route.
    const img = items[1]!.querySelector('img');
    expect(img).toHaveAttribute('src', `/api/v1/catalog/courses/${ID(2)}/cover`);
    expect(img).toHaveAttribute('alt', '');
  });

  it('a filter change puts the filters in the address (the server reads the first page)', async () => {
    const user = userEvent.setup();
    render(
      <CourseCatalog initial={page([card(1)])} filters={NO_CATALOG_FILTERS} options={OPTIONS} />,
    );
    await user.click(screen.getByRole('combobox', { name: 'Level' }));
    await user.click(await screen.findByRole('option', { name: 'Advanced' }));
    expect(replace).toHaveBeenCalledWith('/learn/catalog?level=advanced', { scroll: false });
  });

  it('search waits for typing to pause, then updates the address', async () => {
    render(
      <CourseCatalog initial={page([card(1)])} filters={NO_CATALOG_FILTERS} options={OPTIONS} />,
    );
    // One change event: key gaps under load must not split the debounce (UX L10).
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search courses' }), {
      target: { value: 'crane' },
    });
    expect(replace).not.toHaveBeenCalled();
    await vi.waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/learn/catalog?q=crane', { scroll: false }),
    );
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it('a menu changed while a search is still waiting keeps the typed text (UX M1)', async () => {
    const user = userEvent.setup();
    render(
      <CourseCatalog initial={page([card(1)])} filters={NO_CATALOG_FILTERS} options={OPTIONS} />,
    );
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search courses' }), {
      target: { value: 'crane' },
    });
    await user.click(screen.getByRole('combobox', { name: 'Level' }));
    await user.click(await screen.findByRole('option', { name: 'Advanced' }));
    expect(replace).toHaveBeenLastCalledWith('/learn/catalog?q=crane&level=advanced', {
      scroll: false,
    });
  });

  it('Clear filters moves focus to the search box, since the button goes (UX M2)', async () => {
    const user = userEvent.setup();
    render(
      <CourseCatalog
        initial={page([])}
        filters={{ ...NO_CATALOG_FILTERS, level: 'advanced' }}
        options={OPTIONS}
      />,
    );
    await user.click(screen.getByRole('button', { name: /Clear filters/ }));
    expect(replace).toHaveBeenCalledWith('/learn/catalog', { scroll: false });
    expect(screen.getByRole('searchbox', { name: 'Search courses' })).toHaveFocus();
  });

  it('course links carry the filters, so Back to the catalog returns to the same list (UX M5)', () => {
    render(
      <CourseCatalog
        initial={page([card(1)])}
        filters={{ ...NO_CATALOG_FILTERS, level: 'beginner', sort: 'newest' }}
        options={OPTIONS}
      />,
    );
    expect(screen.getByRole('link', { name: 'Course 1 (Demo)' })).toHaveAttribute(
      'href',
      `/learn/catalog/${ID(1)}?level=beginner&sort=newest`,
    );
  });

  it('a Filters toggle names the active count and controls the menus (small screens, UX M4)', async () => {
    const user = userEvent.setup();
    render(
      <CourseCatalog
        initial={page([card(1)])}
        filters={{ ...NO_CATALOG_FILTERS, level: 'beginner' }}
        options={OPTIONS}
      />,
    );
    const toggle = screen.getByRole('button', { name: 'Filters (1)' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const menus = document.getElementById(toggle.getAttribute('aria-controls')!)!;
    expect(within(menus).getByRole('combobox', { name: 'Level' })).toBeInTheDocument();
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });

  it('Show more adds the next page, moves focus to the first new course, and goes when none are left', async () => {
    const user = userEvent.setup();
    const calls = api([['/catalog/courses', { status: 200, body: page([card(3)]).data }]]);
    render(
      <CourseCatalog
        initial={page([card(1), card(2)], 'cursor-1')}
        filters={{ ...NO_CATALOG_FILTERS, level: 'beginner' }}
        options={OPTIONS}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Showing 2 courses. More are available.');
    await user.click(screen.getByRole('button', { name: 'Show more courses' }));
    const added = await screen.findByRole('link', { name: 'Course 3 (Demo)' });
    await vi.waitFor(() => expect(added).toHaveFocus());
    // The next page is asked for with the same filters and the cursor.
    expect(calls[0]).toBe('/catalog/courses?level=beginner&cursor=cursor-1');
    expect(screen.queryByRole('button', { name: 'Show more courses' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('3 courses.');
  });

  it('an empty catalog points to My learning; no match leaves one way to clear the filters', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <CourseCatalog initial={page([])} filters={NO_CATALOG_FILTERS} options={OPTIONS} />,
    );
    expect(
      screen.getByRole('heading', { name: 'No courses in the catalog yet' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My learning' })).toHaveAttribute(
      'href',
      '/learn/my-learning',
    );
    rerender(
      <CourseCatalog
        initial={page([])}
        filters={{ ...NO_CATALOG_FILTERS, q: 'zzz' }}
        options={OPTIONS}
      />,
    );
    expect(screen.getByRole('heading', { name: 'No courses match' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Clear filters' })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(replace).toHaveBeenCalledWith('/learn/catalog', { scroll: false });
  });

  it('a failed read says so and offers to try again', async () => {
    const user = userEvent.setup();
    render(
      <CourseCatalog
        initial={{
          ok: false,
          status: 500,
          error: { code: 'INTERNAL', message: 'x', requestId: 'req-catalog-1' },
        }}
        filters={NO_CATALOG_FILTERS}
        options={OPTIONS}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('The courses could not be loaded');
    expect(screen.getByRole('alert')).toHaveTextContent('req-catalog-1');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refresh).toHaveBeenCalled();
  });

  it('without filter options, the category and tag menus are left out', () => {
    render(
      <CourseCatalog
        initial={page([card(1)])}
        filters={NO_CATALOG_FILTERS}
        options={{ categories: [], tags: [] }}
      />,
    );
    expect(screen.queryByRole('combobox', { name: 'Category' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Tag' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Duration' })).toBeInTheDocument();
  });
});

describe('CatalogCourseDetailView', () => {
  const detail: CatalogCourseDetail = {
    ...card(1, { durationMinutes: 50 }),
    description: 'Why and how to isolate energy.',
    tags: [{ id: ID(91), name: 'Energy' }],
    objectives: ['Apply a personal lock'],
    audience: 'Maintenance staff',
    prerequisites: null,
    versionNumber: 2,
    modules: [
      {
        title: 'Prepare',
        lessons: [
          { title: 'Why isolate', type: 'text', required: true, durationMinutes: 5 },
          { title: 'Regulation', type: 'link', required: false, durationMinutes: null },
        ],
      },
    ],
    totals: { modules: 1, lessons: 2 },
  };

  it('shows the marketing fields and outline, and how to get the course — no Enrol button', () => {
    render(<CatalogCourseDetailView course={detail} />);
    expect(screen.getByRole('heading', { name: 'What you will learn' })).toBeInTheDocument();
    expect(screen.getByText('Apply a personal lock')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Before you start' })).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: 'Module 1: Prepare' }),
    ).toBeInTheDocument();
    expect(screen.getByText('1.2 Regulation')).toBeInTheDocument();
    expect(screen.getByText('Optional')).toBeInTheDocument();
    expect(screen.getByText('Version 2')).toBeInTheDocument();
    expect(screen.getByText(/ask your manager to assign it to you/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
