import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  CourseAdminView,
  CourseContentView,
  CourseDraftView,
  CourseVersionListPage,
  PublishCheckView,
} from '@vachelearn/contracts';
import {
  CourseStatusSection,
  PublishedVersionNotice,
  PublishPanel,
  VersionHistory,
} from './course-publishing';

const refresh = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, replace, push: vi.fn() }) }));

const ID = (n: number) => `0190f0a0-0000-7000-8000-${String(n).padStart(12, '0')}`;
const COURSE_ID = ID(1);
const DRAFT_ID = ID(2);

const DRAFT: CourseDraftView = {
  id: DRAFT_ID,
  version: 7,
  title: 'Lockout tagout (Demo)',
  summary: 'Isolate energy',
  description: null,
  category: null,
  tags: [],
  level: null,
  deliveryMode: null,
  language: 'en',
  durationMinutes: null,
  objectives: ['Apply a lock'],
  audience: null,
  prerequisites: null,
  cover: null,
  visibility: 'assigned_only',
  updatedAt: '2026-11-27T08:00:00.000Z',
};

const course = (over: Partial<CourseAdminView> = {}): CourseAdminView => ({
  id: COURSE_ID,
  slug: 'lockout-tagout',
  title: 'Lockout tagout (Demo)',
  status: 'draft',
  owner: { membershipId: ID(9), displayName: 'Admin (Demo)' },
  publishedVersion: null,
  draft: DRAFT,
  createdAt: '2026-11-27T08:00:00.000Z',
  updatedAt: '2026-11-27T08:00:00.000Z',
  canEdit: true,
  canStartDraft: false,
  canPublish: true,
  canArchive: true,
  archived: null,
  ...over,
});

const MODULE = ID(10);
const LESSON = ID(20);
const outline: CourseContentView = {
  courseId: COURSE_ID,
  courseTitle: 'Lockout tagout (Demo)',
  source: { status: 'draft', versionNumber: null },
  version: 7,
  canEdit: true,
  modules: [
    {
      id: MODULE,
      title: 'Prepare',
      lessons: [
        {
          id: LESSON,
          title: 'Why isolate',
          type: 'text',
          required: true,
          durationMinutes: null,
          completionRule: 'manual',
          url: null,
          asset: null,
          missing: 'body',
        },
      ],
    },
  ],
  totals: { modules: 1, lessons: 1, durationMinutes: 0 },
};

const check = (over: Partial<PublishCheckView> = {}): PublishCheckView => ({
  draftId: DRAFT_ID,
  version: 7,
  nextVersionNumber: 1,
  issues: [],
  ...over,
});

const SESSION = {
  user: { id: ID(99), email: 'admin@example.test', displayName: 'Admin (Demo)' },
  activeTenant: null,
  support: null,
  csrfToken: 'c'.repeat(32),
  expiresAt: '2026-11-27T10:00:00.000Z',
};

/** A fetch stub answering by path prefix; records each call. */
function api(routes: [string, { status: number; body?: unknown }][]) {
  const calls: { path: string; method: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const path = url.replace('/api/v1', '');
      calls.push({
        path,
        method: init.method ?? 'GET',
        body: init.body ? JSON.parse(String(init.body)) : undefined,
      });
      const route = routes.find(([prefix]) => path.startsWith(prefix))?.[1] ?? { status: 500 };
      return new Response(route.body === undefined ? null : JSON.stringify(route.body), {
        status: route.status,
      });
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  refresh.mockReset();
  replace.mockReset();
});

describe('PublishPanel', () => {
  it('lists each problem in plain words with a link to where it is fixed, and offers no Publish button', () => {
    render(
      <PublishPanel
        course={course()}
        outline={outline}
        check={check({
          issues: [
            { code: 'category_required', field: 'categoryId' },
            {
              code: 'lesson_text_missing',
              field: `lessons.${LESSON}`,
              moduleId: MODULE,
              lessonId: LESSON,
            },
            { code: 'empty_module', field: `modules.${ID(11)}`, moduleId: ID(11) },
          ],
        })}
      />,
    );
    expect(screen.getByText('Fix 3 problems to publish:')).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(within(items[0]!).getByText('Choose a category.')).toBeInTheDocument();
    expect(
      within(items[0]!).getByRole('link', { name: 'Go to basic information' }),
    ).toHaveAttribute('href', `/admin/courses/${COURSE_ID}`);
    expect(within(items[1]!).getByText('Lesson “Why isolate” has no text.')).toBeInTheDocument();
    expect(within(items[1]!).getByRole('link', { name: 'Edit this lesson' })).toHaveAttribute(
      'href',
      `/admin/courses/${COURSE_ID}/content?edit=${LESSON}`,
    );
    // A module the outline no longer has is still reported, without inventing a name.
    expect(
      within(items[2]!).getByText('A module that was removed has no lessons. Check again.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Publish version/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeInTheDocument();
  });

  it('publishes after confirming, with the token and the note, then shows the result on the page', async () => {
    const user = userEvent.setup();
    const calls = api([
      ['/auth/me', { status: 200, body: SESSION }],
      [
        `/courses/${COURSE_ID}/versions/${DRAFT_ID}/publish`,
        {
          status: 200,
          body: course({
            status: 'published',
            publishedVersion: 1,
            draft: null,
            canStartDraft: true,
          }),
        },
      ],
    ]);
    render(<PublishPanel course={course()} outline={outline} check={check()} />);
    expect(
      screen.getByRole('heading', { name: 'Ready to publish as version 1' }),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText('What changed (optional)'), '  First release  ');
    await user.click(screen.getByRole('button', { name: 'Publish version 1' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Publish version 1?' });
    expect(dialog).toHaveTextContent('cannot be changed');
    // The fixture draft is assigned-only (D-144): the confirmation says who will find it.
    expect(dialog).toHaveTextContent('It will not be in the catalog');
    await user.click(within(dialog).getByRole('button', { name: 'Publish version 1' }));
    const publish = calls.find((c) => c.path.endsWith('/publish'));
    expect(publish).toMatchObject({ method: 'POST', body: { version: 7, note: 'First release' } });
    expect(replace).toHaveBeenCalledWith(`/admin/courses/${COURSE_ID}/publishing?notice=published`);
  });

  it('a draft that changed since the list was read: the page reloads with ?refused= so the reason survives the re-render', async () => {
    const user = userEvent.setup();
    api([
      ['/auth/me', { status: 200, body: SESSION }],
      [
        `/courses/${COURSE_ID}/versions/${DRAFT_ID}/publish`,
        {
          status: 422,
          body: {
            error: {
              code: 'VALIDATION_FAILED',
              message: 'server text',
              requestId: 'req_1',
              fieldErrors: [{ field: 'summary', code: 'summary_required', message: 'server text' }],
            },
          },
        },
      ],
    ]);
    render(<PublishPanel course={course()} outline={outline} check={check()} />);
    await user.click(screen.getByRole('button', { name: 'Publish version 1' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Publish version 1',
      }),
    );
    await vi.waitFor(() =>
      expect(replace).toHaveBeenCalledWith(`/admin/courses/${COURSE_ID}/publishing?refused=issues`),
    );
    // Not shown twice: the page's notice says it, not a section alert that the re-render would remove.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('a refusal the page state does not explain (support read-only) stays in place, focused', async () => {
    const user = userEvent.setup();
    api([
      ['/auth/me', { status: 200, body: SESSION }],
      [
        `/courses/${COURSE_ID}/versions/${DRAFT_ID}/publish`,
        {
          status: 403,
          body: { error: { code: 'SUPPORT_READ_ONLY', message: 'server text', requestId: 'r' } },
        },
      ],
    ]);
    render(<PublishPanel course={course()} outline={outline} check={check()} />);
    await user.click(screen.getByRole('button', { name: 'Publish version 1' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Publish version 1',
      }),
    );
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/read-only/);
    await vi.waitFor(() => expect(alert).toHaveFocus());
    expect(replace).not.toHaveBeenCalled();
  });

  it('Check again re-reads the page and announces what is left', async () => {
    const user = userEvent.setup();
    const issues = check({ issues: [{ code: 'summary_required', field: 'summary' }] });
    const { rerender } = render(
      <PublishPanel course={course()} outline={outline} check={issues} />,
    );
    await user.click(screen.getByRole('button', { name: 'Check again' }));
    expect(refresh).toHaveBeenCalled();
    rerender(<PublishPanel course={course()} outline={outline} check={{ ...issues }} />);
    await vi.waitFor(() =>
      expect(screen.getByText('Checked: 1 problem left.')).toBeInTheDocument(),
    );
    // Every problem fixed: the button goes, so focus moves to "Ready to publish".
    rerender(<PublishPanel course={course()} outline={outline} check={check()} />);
    await vi.waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Ready to publish as version 1' })).toHaveFocus(),
    );
  });

  it('an archived course with a draft says why it cannot be published, not who may publish', () => {
    render(
      <PublishPanel
        course={course({ status: 'archived', canEdit: false, canPublish: false })}
        outline={outline}
        check={check()}
      />,
    );
    expect(
      screen.getByText('This course is archived. Restore it to edit or publish the draft.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Only a Tenant Admin can publish.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('readers see the list without actions and are told who publishes', () => {
    render(
      <PublishPanel
        course={course({ canEdit: false, canPublish: false, canArchive: false })}
        outline={outline}
        check={check({ issues: [{ code: 'summary_required', field: 'summary' }] })}
      />,
    );
    expect(screen.getByText('Add a summary.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('Only a Tenant Admin can publish.')).toBeInTheDocument();
  });

  it('a published course with a draft offers Discard changes, which states its impact and names the token', async () => {
    const user = userEvent.setup();
    const calls = api([
      ['/auth/me', { status: 200, body: SESSION }],
      [
        `/courses/${COURSE_ID}/draft`,
        { status: 200, body: course({ publishedVersion: 2, draft: null }) },
      ],
    ]);
    render(
      <PublishPanel
        course={course({ status: 'published', publishedVersion: 2 })}
        outline={outline}
        check={check({ nextVersionNumber: 3 })}
      />,
    );
    expect(screen.getByRole('button', { name: 'Publish version 3' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Discard changes' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Discard the draft?' });
    expect(dialog).toHaveTextContent('Version 2 stays as it is. This cannot be undone.');
    await user.click(within(dialog).getByRole('button', { name: 'Discard changes' }));
    expect(calls.find((c) => c.method === 'DELETE')?.path).toBe(
      `/courses/${COURSE_ID}/draft?version=7`,
    );
    expect(replace).toHaveBeenCalledWith(`/admin/courses/${COURSE_ID}/publishing?notice=discarded`);
  });

  it('with no draft: which version learners get, and Edit course for a Tenant Admin', async () => {
    const user = userEvent.setup();
    const calls = api([
      ['/auth/me', { status: 200, body: SESSION }],
      [`/courses/${COURSE_ID}/draft`, { status: 201, body: course({ publishedVersion: 2 }) }],
    ]);
    render(
      <PublishPanel
        course={course({
          status: 'published',
          publishedVersion: 2,
          draft: null,
          canEdit: false,
          canPublish: false,
          canStartDraft: true,
        })}
        outline={null}
        check={null}
      />,
    );
    expect(screen.getByText('No unpublished changes. Learners get version 2.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit course' }));
    expect(calls.find((c) => c.method === 'POST')?.path).toBe(`/courses/${COURSE_ID}/draft`);
    expect(replace).toHaveBeenCalledWith(
      `/admin/courses/${COURSE_ID}/publishing?notice=draft-started`,
    );
  });
});

describe('PublishedVersionNotice', () => {
  it('names the published version; readers get no Edit course button; archived courses point to Publishing', () => {
    const { rerender } = render(
      <PublishedVersionNotice
        course={course({
          status: 'published',
          publishedVersion: 3,
          draft: null,
          canStartDraft: false,
        })}
        returnTo="/x"
      />,
    );
    expect(screen.getByText(/This is published version 3, read-only/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    rerender(
      <PublishedVersionNotice
        course={course({ status: 'archived', publishedVersion: 3, draft: null })}
        returnTo="/x"
      />,
    );
    expect(screen.getByRole('link', { name: 'Publishing' })).toHaveAttribute(
      'href',
      `/admin/courses/${COURSE_ID}/publishing`,
    );
    // Readers are not told to restore it.
    rerender(
      <PublishedVersionNotice
        course={course({ status: 'archived', publishedVersion: 3, draft: null, canArchive: false })}
        returnTo="/x"
      />,
    );
    expect(
      screen.getByText(/no one can be newly enrolled, and it cannot be changed/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});

describe('VersionHistory', () => {
  const page = (n: number, next: string | null): CourseVersionListPage => ({
    data: [
      {
        id: ID(100 + n),
        versionNumber: n,
        title: `Lockout tagout v${n}`,
        publishedAt: '2026-11-27T06:00:00.000Z',
        publishedBy: { displayName: 'Admin (Demo)' },
        note: n === 2 ? 'New video' : null,
        current: n === 2,
      },
    ],
    page: { nextCursor: next, limit: 25 },
  });

  it('a table of versions, the current one marked by text; older versions load on request', async () => {
    const user = userEvent.setup();
    api([[`/courses/${COURSE_ID}/versions`, { status: 200, body: page(1, null) }]]);
    render(<VersionHistory courseId={COURSE_ID} initial={page(2, 'cursor-1')} />);
    const table = screen.getByRole('table', { name: 'Published versions, newest first' });
    expect(within(table).getByRole('rowheader', { name: /Version 2/ })).toHaveTextContent(
      'Current',
    );
    expect(within(table).getByText('New video')).toBeInTheDocument();
    // The scroll region can be reached by keyboard at 360 px.
    expect(
      screen.getByRole('region', { name: 'Published versions, newest first' }),
    ).toHaveAttribute('tabindex', '0');
    await user.click(screen.getByRole('button', { name: 'Show older versions' }));
    expect(await within(table).findByText('Lockout tagout v1')).toBeInTheDocument();
    // The button goes with the last page: focus moves to the first added version, and the count is announced.
    await vi.waitFor(() =>
      expect(within(table).getByRole('rowheader', { name: 'Version 1' })).toHaveFocus(),
    );
    expect(screen.getByText('1 older version shown.')).toBeInTheDocument();
    expect(within(table).getByText('No note')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show older versions' })).not.toBeInTheDocument();
  });

  it('says so when nothing is published yet', () => {
    render(
      <VersionHistory
        courseId={COURSE_ID}
        initial={{ data: [], page: { nextCursor: null, limit: 25 } }}
      />,
    );
    expect(screen.getByText('No version has been published yet.')).toBeInTheDocument();
  });
});

describe('CourseStatusSection', () => {
  it('archives with a reason after stating the impact', async () => {
    const user = userEvent.setup();
    const calls = api([
      ['/auth/me', { status: 200, body: SESSION }],
      [`/courses/${COURSE_ID}/archive`, { status: 200, body: course({ status: 'archived' }) }],
    ]);
    render(<CourseStatusSection course={course({ status: 'published', publishedVersion: 1 })} />);
    await user.click(screen.getByRole('button', { name: 'Archive course' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Archive Lockout tagout (Demo)?',
    });
    expect(dialog).toHaveTextContent('keep their progress and certificates');
    await user.click(within(dialog).getByRole('button', { name: 'Archive course' }));
    expect(
      within(dialog).getByText('Enter a reason of at least 3 characters.'),
    ).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/Reason/), 'Replaced by the 2027 course');
    await user.click(within(dialog).getByRole('button', { name: 'Archive course' }));
    expect(calls.find((c) => c.path.endsWith('/archive'))?.body).toEqual({
      reason: 'Replaced by the 2027 course',
    });
    expect(replace).toHaveBeenCalledWith(`/admin/courses/${COURSE_ID}/publishing?notice=archived`);
  });

  it('an archived course shows when and why to archivers, and offers Restore; readers see no button', () => {
    const archived = course({
      status: 'archived',
      archived: { at: '2026-11-27T06:00:00.000Z', reason: 'Retired' },
    });
    const { rerender } = render(<CourseStatusSection course={archived} />);
    expect(screen.getByText('Reason: Retired')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restore course' })).toBeInTheDocument();
    rerender(
      <CourseStatusSection
        course={{
          ...archived,
          canArchive: false,
          archived: { at: archived.archived!.at, reason: null },
        }}
      />,
    );
    expect(screen.queryByText(/Reason:/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
