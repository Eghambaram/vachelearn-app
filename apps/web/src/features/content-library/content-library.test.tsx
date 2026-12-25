import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ContentItemSummary, ContentItemView } from '@vachelearn/contracts';
import { AddContentForm } from './add-content-form';
import { ContentItemDetail } from './content-item-detail';
import { LibraryList } from './library-list';
import { LibraryPicker } from './library-picker';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));

const ID = (n: number) => `0190f0a0-0000-7000-8000-${String(n).padStart(12, '0')}`;
const SESSION = {
  user: { id: ID(99), email: 'admin@example.test', displayName: 'Admin (Demo)' },
  activeTenant: null,
  support: null,
  csrfToken: 'c'.repeat(32),
  expiresAt: '2026-12-30T10:00:00.000Z',
};

const summary = (
  n: number,
  title: string,
  over: Partial<ContentItemSummary> = {},
): ContentItemSummary => ({
  id: ID(n),
  title,
  kind: 'video',
  status: 'active',
  file: {
    assetId: ID(100 + n),
    status: 'ready',
    fileName: `${title}.mp4`,
    contentType: 'video/mp4',
    sizeBytes: 12_400_000,
  },
  language: null,
  durationMinutes: null,
  usedInLessons: 0,
  createdAt: '2026-12-24T08:00:00.000Z',
  updatedAt: '2026-12-24T08:00:00.000Z',
  ...over,
});
const view = (over: Partial<ContentItemView> = {}): ContentItemView => ({
  ...summary(1, 'Lockout demo'),
  description: null,
  version: 1,
  archivedAt: null,
  archivedReason: null,
  createdBy: { displayName: 'Admin (Demo)' },
  usage: [],
  ...over,
});
const page = (data: ContentItemSummary[], nextCursor: string | null = null) => ({
  data,
  page: { limit: 25, nextCursor },
});

type Route = [method: string, prefix: string, response: { status: number; body?: unknown }];
function api(routes: Route[]) {
  const calls: { path: string; method: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const path = url.replace('/api/v1', '');
      const method = init.method ?? 'GET';
      if (path === '/auth/me') return new Response(JSON.stringify(SESSION), { status: 200 });
      calls.push({
        path,
        method,
        body:
          init.body instanceof FormData
            ? 'file'
            : init.body
              ? JSON.parse(String(init.body))
              : undefined,
      });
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

afterEach(() => {
  vi.unstubAllGlobals();
  push.mockReset();
});
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});

describe('LibraryList', () => {
  it('lists items with their type, file, use and status; links to each', () => {
    render(
      <LibraryList
        initial={{
          ok: true,
          data: page([
            summary(1, 'Lockout demo', { usedInLessons: 2 }),
            summary(2, 'Steps', {
              kind: 'document',
              file: {
                assetId: ID(102),
                status: 'ready',
                fileName: 'Steps.pdf',
                contentType: 'application/pdf',
                sizeBytes: 820_000,
              },
            }),
          ]),
        }}
        canAdd
      />,
    );
    const table = screen.getByRole('table', { name: 'Content library' });
    expect(within(table).getByRole('link', { name: 'Lockout demo' })).toHaveAttribute(
      'href',
      `/admin/library/${ID(1)}`,
    );
    expect(within(table).getByText('2 lessons')).toBeInTheDocument();
    expect(within(table).getByText('Steps.pdf')).toBeInTheDocument();
    expect(within(table).getByText('820 KB')).toBeInTheDocument();
    expect(within(table).getByText('Document')).toBeInTheDocument();
  });

  it('a type filter asks the API again with it', async () => {
    const calls = api([['GET', '/content-items', { status: 200, body: page([]) }]]);
    const user = userEvent.setup();
    render(<LibraryList initial={{ ok: true, data: page([]) }} canAdd />);
    expect(screen.getByRole('heading', { name: 'No content yet' })).toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: 'Type' }));
    await user.click(await screen.findByRole('option', { name: 'Video' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]!.path).toContain('kind=video');
    expect(calls[0]!.path).toContain('status=active');
  });
});

describe('AddContentForm', () => {
  it('needs a file, and refuses an unsupported type before uploading', async () => {
    const calls = api([]);
    const user = userEvent.setup({ applyAccept: false });
    render(<AddContentForm />);
    expect(screen.getByLabelText(/File/)).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Add to the library' }));
    expect(screen.getByText('Choose a video or a PDF file.')).toBeInTheDocument();
    await user.upload(
      screen.getByLabelText(/File/),
      new File(['x'], 'notes.txt', { type: 'text/plain' }),
    );
    await user.click(screen.getByRole('button', { name: 'Add to the library' }));
    expect(screen.getByText(/This file type is not supported/)).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('uploads the file, saves its details on the new item (version 1), then opens it', async () => {
    const calls = api([
      [
        'POST',
        '/assets',
        {
          status: 201,
          body: {
            id: ID(101),
            kind: 'video',
            purpose: 'lesson_file',
            status: 'processing',
            contentType: 'video/mp4',
            sizeBytes: 10,
            sha256: 'a'.repeat(64),
            fileName: 'loto.mp4',
            scanStatus: 'not_scanned',
            failureReason: null,
            createdAt: '2026-12-24T08:00:00.000Z',
            readyAt: null,
            contentItemId: ID(1),
          },
        },
      ],
      ['PATCH', `/content-items/${ID(1)}`, { status: 200, body: view() }],
    ]);
    const user = userEvent.setup();
    render(<AddContentForm />);
    await user.upload(
      screen.getByLabelText(/File/),
      new File(['x'], 'loto.mp4', { type: 'video/mp4' }),
    );
    await user.type(screen.getByLabelText(/^Title/), 'Lockout demo');
    await user.type(screen.getByLabelText(/Duration/), '12');
    await user.click(screen.getByRole('button', { name: 'Add to the library' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/admin/library/${ID(1)}?added=1`));
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      'POST /assets?kind=video',
      `PATCH /content-items/${ID(1)}`,
    ]);
    expect(calls[1]!.body).toEqual({ version: 1, title: 'Lockout demo', durationMinutes: 12 });
  });

  it('a refused upload shows our sentence on the file field and opens nothing', async () => {
    api([
      [
        'POST',
        '/assets',
        {
          status: 422,
          body: {
            error: {
              code: 'VALIDATION_FAILED',
              message: 'x',
              requestId: 'r',
              fieldErrors: [{ field: 'file', code: 'too_large', message: 'x' }],
            },
          },
        },
      ],
    ]);
    const user = userEvent.setup();
    render(<AddContentForm />);
    await user.upload(
      screen.getByLabelText(/File/),
      new File(['x'], 'big.mp4', { type: 'video/mp4' }),
    );
    await user.click(screen.getByRole('button', { name: 'Add to the library' }));
    expect(await screen.findByText(/too large|larger/i)).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});

describe('ContentItemDetail', () => {
  it('saves only the changed fields with the version read, and shows the answer', async () => {
    const calls = api([
      [
        'PATCH',
        `/content-items/${ID(1)}`,
        { status: 200, body: view({ title: 'Lockout demo (Pune)', version: 2 }) },
      ],
    ]);
    const user = userEvent.setup();
    render(<ContentItemDetail item={view()} canManage arrival={null} />);
    const title = screen.getByLabelText(/^Title/);
    await user.clear(title);
    await user.type(title, 'Lockout demo (Pune)');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Changes saved.')).toBeInTheDocument();
    expect(calls[0]!.body).toEqual({ version: 1, title: 'Lockout demo (Pune)' });
  });

  it('a stale save says someone changed it meanwhile', async () => {
    api([
      [
        'PATCH',
        `/content-items/${ID(1)}`,
        { status: 409, body: { error: { code: 'CONFLICT', message: 'x', requestId: 'r' } } },
      ],
    ]);
    const user = userEvent.setup();
    render(<ContentItemDetail item={view()} canManage arrival={null} />);
    await user.type(screen.getByLabelText(/Duration/), '5');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/changed this item meanwhile/)).toBeInTheDocument();
  });

  it('archiving states its impact on lessons, needs a reason, and shows the archived state', async () => {
    const calls = api([
      [
        'POST',
        `/content-items/${ID(1)}/archive`,
        {
          status: 200,
          body: view({
            status: 'archived',
            archivedAt: '2026-12-24T09:00:00.000Z',
            archivedReason: 'Replaced',
            usedInLessons: 2,
            version: 2,
          }),
        },
      ],
    ]);
    const user = userEvent.setup();
    render(<ContentItemDetail item={view({ usedInLessons: 2 })} canManage arrival={null} />);
    await user.click(screen.getByRole('button', { name: 'Archive' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/stays on the 2 lessons that use it/)).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/Reason/), 'Replaced');
    await user.click(within(dialog).getByRole('button', { name: 'Archive' }));
    expect(await screen.findByText(/Archived. It stays on the lessons/)).toBeInTheDocument();
    expect(calls[0]!.body).toEqual({ reason: 'Replaced' });
    expect(screen.getByRole('button', { name: 'Restore' })).toBeInTheDocument();
  });

  it('lists where the file is used, with links to each course’s content', () => {
    render(
      <ContentItemDetail
        item={view({
          usedInLessons: 1,
          usage: [
            {
              courseId: ID(50),
              courseTitle: 'Lockout tagout',
              versionNumber: 2,
              versionStatus: 'published',
              lessonId: ID(60),
              lessonTitle: 'Watch the demo',
            },
          ],
        })}
        canManage={false}
        arrival={null}
      />,
    );
    const table = screen.getByRole('table', { name: 'Used in' });
    expect(within(table).getByRole('link', { name: 'Lockout tagout' })).toHaveAttribute(
      'href',
      `/admin/courses/${ID(50)}/content`,
    );
    expect(within(table).getByText('Version 2')).toBeInTheDocument();
    // Read-only without content.manage: no save, no archive.
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Archive' })).toBeNull();
  });
});

describe('LibraryPicker', () => {
  it('lists active usable items of the lesson’s kind by title and hands back the choice', async () => {
    const calls = api([
      [
        'GET',
        '/content-items',
        {
          status: 200,
          body: page([
            summary(1, 'Lockout demo'),
            summary(2, 'Broken', {
              file: {
                assetId: ID(102),
                status: 'failed',
                fileName: 'b.mp4',
                contentType: 'video/mp4',
                sizeBytes: 1,
              },
            }),
          ]),
        },
      ],
    ]);
    const onChoose = vi.fn();
    const user = userEvent.setup();
    render(<LibraryPicker kind="video" onChoose={onChoose} />);
    await user.click(screen.getByRole('button', { name: 'Choose from the library' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('Lockout demo');
    expect(within(dialog).queryByText('Broken')).toBeNull();
    expect(calls[0]!.path).toContain('kind=video');
    expect(calls[0]!.path).toContain('status=active');
    expect(calls[0]!.path).toContain('sort=title');
    await user.click(within(dialog).getByRole('button', { name: /Use this/ }));
    expect(onChoose).toHaveBeenCalledWith(expect.objectContaining({ id: ID(1) }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
