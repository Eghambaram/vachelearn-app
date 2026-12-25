import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  ContentLesson,
  ContentModule,
  CourseContentView,
  LessonDetailView,
} from '@vachelearn/contracts';
import { ContentEditor } from './content-editor';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const ID = (n: number) => `0190f0a0-0000-7000-8000-${String(n).padStart(12, '0')}`;
const COURSE = ID(1);
const SESSION = {
  user: { id: ID(99), email: 'admin@example.test', displayName: 'Admin (Demo)' },
  activeTenant: null,
  support: null,
  csrfToken: 'c'.repeat(32),
  expiresAt: '2026-11-20T10:00:00.000Z',
};

const lesson = (n: number, title: string, over: Partial<ContentLesson> = {}): ContentLesson => ({
  id: ID(100 + n),
  title,
  type: 'text',
  required: true,
  durationMinutes: null,
  completionRule: 'manual',
  url: null,
  asset: null,
  missing: null,
  ...over,
});
const mod = (n: number, title: string, lessons: ContentLesson[]): ContentModule => ({
  id: ID(10 + n),
  title,
  lessons,
});
const outline = (
  modules: ContentModule[],
  over: Partial<CourseContentView> = {},
): CourseContentView => ({
  courseId: COURSE,
  courseTitle: 'Lockout tagout (Demo)',
  source: { status: 'draft', versionNumber: null },
  version: 5,
  canEdit: true,
  modules,
  totals: {
    modules: modules.length,
    lessons: modules.reduce((n, m) => n + m.lessons.length, 0),
    durationMinutes: 0,
  },
  ...over,
});

const WHY = lesson(1, 'Why isolate', { durationMinutes: 5 });
const REG = lesson(2, 'Regulation', {
  type: 'link',
  url: 'https://example.com/loto',
  required: false,
});
const DEMO = lesson(3, 'Demo video', {
  type: 'video',
  completionRule: 'watched_90',
  missing: 'file',
});
const PREPARE = mod(1, 'Prepare', [WHY, REG]);
const PRACTISE = mod(2, 'Practise', [DEMO]);
const BUILT = outline([PREPARE, PRACTISE]);

type Route = [method: string, prefix: string, response: { status: number; body?: unknown }];

/** A fetch stub answering by method + path prefix (first match); records each call. */
function api(routes: Route[]) {
  const calls: { path: string; method: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const path = url.replace('/api/v1', '');
      const method = init.method ?? 'GET';
      calls.push({
        path,
        method,
        body:
          init.body instanceof FormData
            ? Object.fromEntries([...init.body.keys()].map((k) => [k, 'file']))
            : init.body
              ? JSON.parse(String(init.body))
              : undefined,
      });
      if (path === '/auth/me') return new Response(JSON.stringify(SESSION), { status: 200 });
      const route = routes.find(([m, prefix]) => m === method && path.startsWith(prefix))?.[2] ?? {
        status: 500,
      };
      return new Response(route.body === undefined ? null : JSON.stringify(route.body), {
        status: route.status,
      });
    }),
  );
  return calls;
}
const changes = <T extends { method: string }>(calls: T[]) =>
  calls.filter((c) => c.method !== 'GET');
const error = (status: number, code: string, fieldErrors?: unknown) => ({
  status,
  body: { error: { code, message: 'x', requestId: 'r', ...(fieldErrors ? { fieldErrors } : {}) } },
});

const base = `/courses/${COURSE}/draft`;
const live = () => document.getElementById('outline-announcer')!;

afterEach(() => vi.unstubAllGlobals());
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => undefined;
  Element.prototype.scrollIntoView ??= () => undefined;
  // Radix's checkbox measures itself; jsdom has no ResizeObserver.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

describe('ContentEditor', () => {
  it('shows modules and lessons with their type, requirement, rule and what is missing', () => {
    render(<ContentEditor courseId={COURSE} initial={BUILT} />);
    expect(screen.getByRole('heading', { level: 3, name: 'Module 1: Prepare' })).toBeVisible();
    expect(screen.getByText('2 modules · 3 lessons')).toBeVisible();
    const demo = screen.getByText('Demo video').closest('li')!;
    expect(within(demo).getByText('Video · Required · Complete when 90% watched')).toBeVisible();
    expect(within(demo).getByText('Needs a file')).toBeVisible();
    const reg = screen.getByText('Regulation').closest('li')!;
    expect(within(reg).getByText('Link · Optional · Learner marks it complete')).toBeVisible();
  });

  it('a reader sees the outline without any control, and why', () => {
    render(
      <ContentEditor
        courseId={COURSE}
        initial={{ ...BUILT, canEdit: false }}
        notice="Only a Tenant Admin can change the content."
      />,
    );
    expect(screen.getByText('Only a Tenant Admin can change the content.')).toBeVisible();
    expect(screen.getByText('Why isolate')).toBeVisible();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('adds a module with the token it holds, shows the API’s outline and announces it', async () => {
    const after = outline([PREPARE, PRACTISE, mod(3, 'Verify', [])], { version: 6 });
    const calls = api([['POST', `${base}/modules`, { status: 201, body: after }]]);
    render(<ContentEditor courseId={COURSE} initial={BUILT} />);
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Add module' }));
    expect(screen.getByLabelText(/New module title/)).toHaveAccessibleDescription(
      /Enter a title of 1 to 120 characters/,
    );
    expect(changes(calls)).toHaveLength(0);
    await user.type(screen.getByLabelText(/New module title/), '  Verify ');
    await user.click(screen.getByRole('button', { name: 'Add module' }));
    expect(await screen.findByRole('heading', { name: 'Module 3: Verify' })).toBeVisible();
    expect(changes(calls)[0]).toMatchObject({
      method: 'POST',
      path: `${base}/modules`,
      body: { version: 5, title: 'Verify' },
    });
    expect(live()).toHaveTextContent('Module Verify added.');
    expect(screen.getByLabelText(/New module title/)).toHaveValue('');
  });

  it('adds a lesson of the chosen type to its module', async () => {
    const after = outline([mod(1, 'Prepare', [WHY, REG, lesson(4, 'Permit')]), PRACTISE]);
    const calls = api([
      ['POST', `${base}/modules/${PREPARE.id}/lessons`, { status: 201, body: after }],
    ]);
    render(<ContentEditor courseId={COURSE} initial={BUILT} />);
    const user = userEvent.setup({ delay: null });
    const form = screen.getByRole('form', { name: 'Add a lesson to Prepare' });
    await user.type(within(form).getByLabelText(/Lesson title/), 'Permit');
    await user.click(within(form).getByLabelText(/Lesson type/));
    await user.click(await screen.findByRole('option', { name: 'Document' }));
    await user.click(within(form).getByRole('button', { name: 'Add lesson' }));
    expect(await screen.findByText('Permit')).toBeVisible();
    expect(changes(calls)[0]!.body).toEqual({ version: 5, title: 'Permit', type: 'document' });
    expect(live()).toHaveTextContent('Lesson Permit added to Prepare.');
  });

  it('moves a lesson down with its button: the API decides, focus stays on the lesson, the move is announced', async () => {
    const after = outline([mod(1, 'Prepare', [REG, WHY]), PRACTISE], { version: 6 });
    const calls = api([['POST', `${base}/lessons/${WHY.id}/move`, { status: 200, body: after }]]);
    render(<ContentEditor courseId={COURSE} initial={BUILT} />);
    const user = userEvent.setup({ delay: null });
    expect(screen.getByRole('button', { name: 'Move Why isolate up' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Move Why isolate down' }));
    await waitFor(() => expect(live()).toHaveTextContent('Why isolate moved to position 2 of 2.'));
    expect(changes(calls)[0]!.body).toEqual({ version: 5, moduleId: PREPARE.id, position: 1 });
    const rows = within(screen.getByText('Module 1: Prepare').closest('li')!).getAllByRole(
      'listitem',
    );
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining('Regulation'),
      expect.stringContaining('Why isolate'),
    ]);
    // At the bottom edge "down" is disabled: focus is on "up".
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Move Why isolate up' })).toHaveFocus(),
    );
  });

  it('moves a module up and sends the complete new order', async () => {
    const after = outline([PRACTISE, PREPARE], { version: 6 });
    const calls = api([['PUT', `${base}/modules/order`, { status: 200, body: after }]]);
    render(<ContentEditor courseId={COURSE} initial={BUILT} />);
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Move Practise up' }));
    expect(await screen.findByRole('heading', { name: 'Module 1: Practise' })).toBeVisible();
    expect(changes(calls)[0]!.body).toEqual({ version: 5, ids: [PRACTISE.id, PREPARE.id] });
    expect(live()).toHaveTextContent('Practise moved to position 1 of 2.');
  });

  it('"Move to module" puts the lesson at the end of the other module', async () => {
    const after = outline([mod(1, 'Prepare', [REG]), mod(2, 'Practise', [DEMO, WHY])]);
    const calls = api([['POST', `${base}/lessons/${WHY.id}/move`, { status: 200, body: after }]]);
    render(<ContentEditor courseId={COURSE} initial={BUILT} />);
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Move to module: Why isolate' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Move to Practise' }));
    await waitFor(() =>
      expect(live()).toHaveTextContent('Why isolate moved to Practise, position 2 of 2.'),
    );
    expect(changes(calls)[0]!.body).toEqual({ version: 5, moduleId: PRACTISE.id, position: 1 });
  });

  it('deleting a module says how many lessons go with it, then sends the token in the query', async () => {
    const after = outline([PRACTISE], { version: 6 });
    const calls = api([['DELETE', `${base}/modules/${PREPARE.id}`, { status: 200, body: after }]]);
    render(<ContentEditor courseId={COURSE} initial={BUILT} />);
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Delete module Prepare' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('The module and its 2 lessons are removed from this draft.');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('Module 1: Prepare')).toBeNull());
    expect(changes(calls)[0]).toMatchObject({
      method: 'DELETE',
      path: `${base}/modules/${PREPARE.id}?version=5`,
    });
    expect(live()).toHaveTextContent('Module Prepare deleted.');
  });

  it('a change made elsewhere meanwhile: says so, keeps the outline, and reloads it on request', async () => {
    const fresh = outline([PREPARE, PRACTISE, mod(3, 'Added elsewhere', [])], { version: 9 });
    const calls = api([
      ['POST', `${base}/lessons/${WHY.id}/move`, error(409, 'CONFLICT')],
      ['GET', `${base}/content`, { status: 200, body: fresh }],
    ]);
    render(<ContentEditor courseId={COURSE} initial={BUILT} />);
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Move Why isolate down' }));
    expect(await screen.findByText('Someone else changed this draft meanwhile')).toBeVisible();
    expect(screen.getByText('Why isolate').closest('li')).toBe(
      screen.getAllByRole('listitem').find((li) => li.textContent?.startsWith('1.1')),
    );
    await user.click(screen.getByRole('button', { name: 'Reload the outline' }));
    expect(await screen.findByRole('heading', { name: 'Module 3: Added elsewhere' })).toBeVisible();
    expect(screen.queryByText('Someone else changed this draft meanwhile')).toBeNull();
    expect(calls.at(-1)).toMatchObject({ method: 'GET', path: `${base}/content` });
    expect(screen.getByRole('heading', { name: 'Course outline' })).toHaveFocus();
  });

  it('a full outline is explained in our words', async () => {
    api([['POST', `${base}/modules`, error(409, 'CONTENT_LIMIT')]]);
    render(<ContentEditor courseId={COURSE} initial={BUILT} />);
    const user = userEvent.setup({ delay: null });
    await user.type(screen.getByLabelText(/New module title/), 'One too many');
    await user.click(screen.getByRole('button', { name: 'Add module' }));
    expect(await screen.findByText(/This outline is full/)).toBeVisible();
  });
});

describe('LessonPanel (through the editor)', () => {
  const detail = (l: ContentLesson, over: Partial<LessonDetailView> = {}): LessonDetailView => ({
    ...l,
    moduleId: PREPARE.id,
    body: null,
    version: 5,
    ...over,
  });

  it('edits a text lesson: loads its text, sends only what changed, and the outline shows the result', async () => {
    const after = outline(
      [mod(1, 'Prepare', [{ ...WHY, title: 'Why we isolate' }, REG]), PRACTISE],
      { version: 6 },
    );
    const calls = api([
      [
        'GET',
        `${base}/lessons/${WHY.id}`,
        { status: 200, body: detail(WHY, { body: 'Old text' }) },
      ],
      ['PATCH', `${base}/lessons/${WHY.id}`, { status: 200, body: after }],
    ]);
    render(<ContentEditor courseId={COURSE} initial={BUILT} />);
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Edit Why isolate' }));
    const panel = await screen.findByRole('dialog', { name: 'Edit lesson: Why isolate' });
    const body = await within(panel).findByLabelText(/Lesson text/);
    expect(body).toHaveValue('Old text');
    expect(within(panel).queryByLabelText(/Web address/)).toBeNull();
    const title = within(panel).getByLabelText(/Lesson title/);
    await user.clear(title);
    await user.type(title, 'Why we isolate');
    await user.clear(body);
    await user.type(body, '## Hazards{Enter}{Enter}- Lock');
    await user.click(within(panel).getByRole('button', { name: 'Save lesson' }));
    expect(await within(panel).findByText('Lesson saved.')).toBeVisible();
    expect(changes(calls)[0]!.body).toEqual({
      version: 5,
      title: 'Why we isolate',
      body: '## Hazards\n\n- Lock',
    });
    expect(live()).toHaveTextContent('Lesson Why we isolate saved.');
  });

  it('a link lesson refuses an address that is not https before sending anything', async () => {
    const calls = api([['GET', `${base}/lessons/${REG.id}`, { status: 200, body: detail(REG) }]]);
    render(<ContentEditor courseId={COURSE} initial={BUILT} />);
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Edit Regulation' }));
    const panel = await screen.findByRole('dialog');
    const url = await within(panel).findByLabelText(/Web address/);
    await user.clear(url);
    await user.type(url, 'http://example.com');
    await user.click(within(panel).getByRole('button', { name: 'Save lesson' }));
    expect(url).toHaveAccessibleDescription(/Enter an https:\/\/ address/);
    expect(url).toHaveFocus();
    expect(changes(calls)).toHaveLength(0);
  });

  it('a document lesson uploads a file, then saving attaches it', async () => {
    const DOC = lesson(5, 'Permit form', {
      type: 'document',
      completionRule: 'acknowledged',
      missing: 'file',
    });
    const view = outline([mod(1, 'Prepare', [DOC])]);
    const asset = {
      id: ID(500),
      kind: 'document',
      purpose: 'lesson_file',
      status: 'ready',
      fileName: 'permit.pdf',
      contentType: 'application/pdf',
      sizeBytes: 1200,
      sha256: 'a'.repeat(64),
      scanStatus: 'not_scanned',
      failureReason: null,
      createdAt: '2026-11-24T08:00:00.000Z',
      readyAt: '2026-11-24T08:00:01.000Z',
      contentItemId: '0190f0a0-0000-7000-8000-000000000777',
    };
    const calls = api([
      ['GET', `${base}/lessons/${DOC.id}`, { status: 200, body: detail(DOC) }],
      ['POST', '/assets?kind=document', { status: 201, body: asset }],
      [
        'PATCH',
        `${base}/lessons/${DOC.id}`,
        {
          status: 200,
          body: outline([
            mod(1, 'Prepare', [
              {
                ...DOC,
                missing: null,
                asset: { id: ID(500), kind: 'document', fileName: 'permit.pdf', status: 'ready' },
              },
            ]),
          ]),
        },
      ],
    ]);
    render(<ContentEditor courseId={COURSE} initial={view} />);
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Edit Permit form' }));
    const panel = await screen.findByRole('dialog');
    const picker = await within(panel).findByLabelText(/Upload a document/);
    expect(picker).toHaveAttribute('accept', 'application/pdf');
    await user.upload(picker, new File(['%PDF-1.4'], 'permit.pdf', { type: 'application/pdf' }));
    expect(await within(panel).findByText(/New file: permit\.pdf \(not saved yet\)/)).toBeVisible();
    await user.click(within(panel).getByRole('button', { name: 'Save lesson' }));
    expect(await within(panel).findByText('Lesson saved.')).toBeVisible();
    expect(changes(calls).map((c) => c.path)).toEqual([
      '/assets?kind=document',
      `${base}/lessons/${DOC.id}`,
    ]);
    expect(changes(calls)[1]!.body).toEqual({ version: 5, assetId: ID(500) });
    await waitFor(() =>
      expect(screen.getByText('Permit form').closest('li')).not.toHaveTextContent('Needs a file'),
    );
  });
});

describe('review fixes (UX review 3.5b)', () => {
  it('a deleted lesson is announced after the dialog closes, and focus goes to the next lesson', async () => {
    const after = outline([mod(1, 'Prepare', [REG]), PRACTISE], { version: 6 });
    api([['DELETE', `${base}/lessons/${WHY.id}`, { status: 200, body: after }]]);
    render(<ContentEditor courseId={COURSE} initial={BUILT} />);
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Delete lesson Why isolate' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('an uploaded file stays stored');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(live()).toHaveTextContent('Lesson Why isolate deleted.'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Edit Regulation' })).toHaveFocus(),
    );
  });

  it('a refused delete: the dialog closes onto the alert that explains it, and nothing is announced as done', async () => {
    api([['DELETE', `${base}/modules/${PREPARE.id}`, error(409, 'CONFLICT')]]);
    render(<ContentEditor courseId={COURSE} initial={BUILT} />);
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Delete module Prepare' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }),
    );
    const alert = await screen.findByText('Someone else changed this draft meanwhile');
    await waitFor(() => expect(alert.closest('[tabindex]')).toHaveFocus());
    expect(live()).not.toHaveTextContent('deleted');
    expect(screen.getByRole('heading', { name: 'Module 1: Prepare' })).toBeVisible();
  });

  it('a title the API refuses is shown on the form that sent it, not at the top', async () => {
    api([
      [
        'POST',
        `${base}/modules`,
        error(422, 'VALIDATION_FAILED', [{ field: 'title', code: 'invalid', message: 'x' }]),
      ],
    ]);
    render(<ContentEditor courseId={COURSE} initial={BUILT} />);
    const user = userEvent.setup({ delay: null });
    const input = screen.getByLabelText(/New module title/);
    await user.type(input, 'Has‮hidden');
    await user.click(screen.getByRole('button', { name: 'Add module' }));
    await waitFor(() =>
      expect(input).toHaveAccessibleDescription(/Enter a title of 1 to 120 characters/),
    );
    expect(input).toHaveFocus();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a refused upload keeps focus on the file input and says why', async () => {
    const DOC = lesson(5, 'Permit form', {
      type: 'document',
      completionRule: 'acknowledged',
      missing: 'file',
    });
    api([
      [
        'GET',
        `${base}/lessons/${DOC.id}`,
        { status: 200, body: { ...DOC, moduleId: PREPARE.id, body: null, version: 5 } },
      ],
      [
        'POST',
        '/assets?kind=document',
        error(422, 'VALIDATION_FAILED', [
          { field: 'file', code: 'type_not_allowed', message: 'x' },
        ]),
      ],
    ]);
    render(<ContentEditor courseId={COURSE} initial={outline([mod(1, 'Prepare', [DOC])])} />);
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Edit Permit form' }));
    const picker = await within(await screen.findByRole('dialog')).findByLabelText(
      /Upload a document/,
    );
    await user.upload(picker, new File(['MZ'], 'permit.pdf', { type: 'application/pdf' }));
    await waitFor(() => expect(picker).toHaveAccessibleDescription(/This file is not a PDF/));
    expect(picker).toHaveFocus();
  });
});

describe('arriving from the preview (Slice 3.5c)', () => {
  it('"Fix in Content" opens that lesson\'s panel; readers never get one', async () => {
    api([
      [
        'GET',
        `${base}/lessons/${WHY.id}`,
        { status: 200, body: { ...WHY, moduleId: PREPARE.id, body: null, version: 5 } },
      ],
    ]);
    const { unmount } = render(
      <ContentEditor courseId={COURSE} initial={BUILT} openLesson={WHY.id} />,
    );
    const dialog = await screen.findByRole('dialog', { name: 'Edit lesson: Why isolate' });
    expect(dialog).toBeVisible();
    // Closing returns focus to that lesson's Edit button, as if it had been opened from there.
    await userEvent
      .setup({ delay: null })
      .click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Edit Why isolate' })).toHaveFocus(),
    );
    unmount();
    render(
      <ContentEditor
        courseId={COURSE}
        initial={{ ...BUILT, canEdit: false }}
        openLesson={WHY.id}
      />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
