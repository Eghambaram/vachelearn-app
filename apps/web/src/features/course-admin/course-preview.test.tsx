import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  ContentLesson,
  ContentModule,
  CourseContentView,
  LessonDetailView,
} from '@vachelearn/contracts';
import { CoursePreview } from './course-preview';
import { parseLessonText, safeHttpsLink } from './lesson-text';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));

const ID = (n: number) => `0190f0a0-0000-7000-8000-${String(n).padStart(12, '0')}`;
const COURSE = ID(1);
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
  totals: { modules: modules.length, lessons: 0, durationMinutes: 0 },
  ...over,
});
const detail = (l: ContentLesson, over: Partial<LessonDetailView> = {}): LessonDetailView => ({
  ...l,
  moduleId: ID(11),
  body: null,
  version: 5,
  ...over,
});

const WHY = lesson(1, 'Why isolate', { durationMinutes: 5 });
const REG = lesson(2, 'Regulation', { type: 'link', url: 'https://example.com/loto' });
const VIDEO = lesson(3, 'Walkthrough', {
  type: 'video',
  asset: { id: ID(500), kind: 'video', fileName: 'walk.mp4', status: 'ready' },
});
const QUIZ = lesson(4, 'Check', { type: 'assessment', completionRule: 'passed' });
const VIEW = outline([mod(1, 'Prepare', [WHY, REG]), mod(2, 'Practise', [VIDEO, QUIZ])]);
const preview = `/admin/courses/${COURSE}/preview?lesson=`;

describe('parseLessonText', () => {
  it('reads headings, lists and paragraphs, and nothing else', () => {
    expect(
      parseLessonText('## Hazards\n\nStored energy\ncan move.\n\n- Lock\n- Tag\nAfter the list'),
    ).toEqual([
      { kind: 'heading', text: 'Hazards' },
      { kind: 'paragraph', text: 'Stored energy\ncan move.' },
      { kind: 'list', items: ['Lock', 'Tag'] },
      { kind: 'paragraph', text: 'After the list' },
    ]);
    expect(parseLessonText('###  not a heading\n-not a list')).toEqual([
      { kind: 'paragraph', text: '###  not a heading\n-not a list' },
    ]);
  });
});

describe('safeHttpsLink', () => {
  it('opens only https addresses with a host and no credentials; shows the host in punycode', () => {
    expect(safeHttpsLink('https://example.com/loto')).toEqual({
      href: 'https://example.com/loto',
      host: 'example.com',
    });
    expect(safeHttpsLink('https://bücher.example/x')?.host).toBe('xn--bcher-kva.example');
    for (const bad of [
      'http://example.com',
      'javascript:alert(1)',
      'data:text/html,x',
      'https://user:pw@example.com',
      '//example.com',
      'not a url',
      null,
    ]) {
      expect(safeHttpsLink(bad)).toBeNull();
    }
  });
});

describe('CoursePreview', () => {
  it('shows the lessons in the saved order, the banner, and Previous / Next', () => {
    render(<CoursePreview view={VIEW} lesson={detail(REG)} />);
    expect(screen.getByText('Preview: progress is not recorded.')).toBeVisible();
    const outlineNav = screen.getByRole('navigation', { name: 'Lessons in this course' });
    expect(
      within(outlineNav)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['1.1Why isolate', '1.2Regulation', '2.1Walkthrough', '2.2Check']);
    expect(within(outlineNav).getByRole('link', { name: /Regulation/ })).toHaveAttribute(
      'aria-current',
      'step',
    );
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('1.2 Regulation');
    const pager = screen.getByRole('navigation', { name: 'Lesson navigation' });
    expect(within(pager).getByRole('link', { name: 'Previous: Why isolate' })).toHaveAttribute(
      'href',
      preview + WHY.id,
    );
    expect(within(pager).getByRole('link', { name: 'Next: Walkthrough' })).toHaveAttribute(
      'href',
      preview + VIDEO.id,
    );
  });

  it('renders text as text: pasted HTML stays characters', () => {
    const { container } = render(
      <CoursePreview
        view={VIEW}
        lesson={detail(WHY, { body: '## Hazards\n\n<script>alert(1)</script><b>x</b>\n\n- Lock' })}
      />,
    );
    expect(screen.getByRole('heading', { level: 3, name: 'Hazards' })).toBeVisible();
    expect(screen.getByText('<script>alert(1)</script><b>x</b>')).toBeVisible();
    expect(container.querySelector('script, b')).toBeNull();
    expect(screen.getByText('Lock').tagName).toBe('LI');
    expect(screen.getByText('Text · Required · 5 min')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Previous: Check' })).toBeNull();
  });

  it('a link lesson opens its https address in a new tab and shows the host; anything else is not a link', () => {
    const { rerender } = render(<CoursePreview view={VIEW} lesson={detail(REG)} />);
    const open = screen.getByRole('link', { name: /Open example\.com/ });
    expect(open).toHaveAttribute('href', 'https://example.com/loto');
    expect(open).toHaveAttribute('target', '_blank');
    expect(open).toHaveAttribute('rel', 'noopener noreferrer');
    expect(open).toHaveAccessibleName('Open example.com (opens in a new tab)');

    rerender(<CoursePreview view={VIEW} lesson={detail(REG, { url: 'javascript:alert(1)' })} />);
    expect(screen.queryByRole('link', { name: /Open / })).toBeNull();
    expect(screen.getByText(/only https:\/\/ addresses are allowed/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Fix in Content' })).toHaveAttribute(
      'href',
      `/admin/courses/${COURSE}/content?edit=${REG.id}`,
    );
  });

  it('readers get no "Fix in Content"; a quiz says it comes later; missing text says so', () => {
    const readOnly = { ...VIEW, canEdit: false };
    const { rerender } = render(<CoursePreview view={readOnly} lesson={detail(WHY)} />);
    expect(screen.getByText('This lesson has no text yet.')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Fix in Content' })).toBeNull();
    rerender(<CoursePreview view={readOnly} lesson={detail(QUIZ)} />);
    expect(screen.getByText(/Quizzes are not available yet/)).toBeVisible();
    expect(screen.queryByRole('link', { name: /^Next/ })).toBeNull();
  });

  it('an empty outline points to Content', () => {
    render(<CoursePreview view={outline([mod(1, 'Prepare', [])])} lesson={null} />);
    expect(screen.getByRole('heading', { name: 'No lessons to preview' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Go to Content' })).toHaveAttribute(
      'href',
      `/admin/courses/${COURSE}/content`,
    );
  });
});

describe('preview files: a broken file is a recoverable error (spec §6 AC)', () => {
  it('a video that does not load says so; Try again loads it afresh and focuses the player', async () => {
    const { container } = render(<CoursePreview view={VIEW} lesson={detail(VIDEO)} />);
    const video = container.querySelector('video')!;
    expect(video).toHaveAttribute('src', `/api/v1/assets/${ID(500)}/content`);
    expect(video).not.toHaveAttribute('autoplay');
    expect(video).toHaveAccessibleName('Video: Walkthrough');
    expect(screen.getByText('No captions have been added to this video yet.')).toBeVisible();

    fireEvent.error(video);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The video could not be loaded.');
    expect(within(alert).getByRole('link', { name: 'Fix in Content' })).toBeVisible();
    await userEvent.setup().click(within(alert).getByRole('button', { name: 'Try again' }));
    const again = container.querySelector('video')!;
    expect(again).not.toBe(video);
    await waitFor(() => expect(again).toHaveFocus());
  });

  it('a file still processing or failed says so; Try again reads the lesson again', async () => {
    const processing = detail(VIDEO, { asset: { ...VIDEO.asset!, status: 'processing' } });
    const { rerender } = render(<CoursePreview view={VIEW} lesson={processing} />);
    expect(screen.getByText('The video is still being processed.')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Fix in Content' })).toBeNull();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(refresh).toHaveBeenCalled();

    const DOC = lesson(5, 'Permit form', {
      type: 'document',
      asset: { id: ID(501), kind: 'document', fileName: 'permit.pdf', status: 'failed' },
    });
    rerender(<CoursePreview view={outline([mod(1, 'Prepare', [DOC])])} lesson={detail(DOC)} />);
    expect(screen.getByText('The file could not be processed.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Fix in Content' })).toBeVisible();
  });

  it('a ready document opens through the asset route in a new tab', () => {
    const DOC = lesson(5, 'Permit form', {
      type: 'document',
      asset: { id: ID(501), kind: 'document', fileName: 'permit.pdf', status: 'ready' },
    });
    render(<CoursePreview view={outline([mod(1, 'Prepare', [DOC])])} lesson={detail(DOC)} />);
    const open = screen.getByRole('link', { name: 'Open permit.pdf (opens in a new tab)' });
    expect(open).toHaveAttribute('href', `/api/v1/assets/${ID(501)}/content`);
    expect(open).toHaveAttribute('rel', 'noopener noreferrer');
  });
});

describe('a video that failed before the page was interactive', () => {
  it("is caught from the element's own error state on mount", async () => {
    // jsdom has no media loading: give the element the state a browser leaves after a failed load.
    Object.defineProperty(HTMLMediaElement.prototype, 'error', {
      configurable: true,
      get: () => ({ code: 4 }),
    });
    try {
      render(<CoursePreview view={VIEW} lesson={detail(VIDEO)} />);
      expect(await screen.findByRole('alert')).toHaveTextContent('The video could not be loaded.');
    } finally {
      delete (HTMLMediaElement.prototype as { error?: unknown }).error;
    }
  });
});

describe('review fixes (UX review 3.5c)', () => {
  it('moving to another lesson moves focus to its title; the first render leaves focus alone', () => {
    const { rerender } = render(<CoursePreview view={VIEW} lesson={detail(WHY)} />);
    const first = screen.getByRole('heading', { level: 2 });
    expect(first).not.toHaveFocus();
    rerender(<CoursePreview view={VIEW} lesson={detail(REG)} />);
    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading).toHaveTextContent('1.2 Regulation');
    expect(heading).toHaveFocus();
  });

  it('Try again on a file still processing says when nothing changed, and focuses the file once it is ready', async () => {
    const DOC = lesson(5, 'Permit form', {
      type: 'document',
      asset: { id: ID(501), kind: 'document', fileName: 'permit.pdf', status: 'processing' },
    });
    const view = outline([mod(1, 'Prepare', [DOC])]);
    const { rerender } = render(<CoursePreview view={view} lesson={detail(DOC)} />);
    expect(screen.getByText('The file is still being processed.')).toBeVisible();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Checked again: not ready yet.')).toBeVisible();
    rerender(
      <CoursePreview
        view={view}
        lesson={detail(DOC, { asset: { ...DOC.asset!, status: 'ready' } })}
      />,
    );
    await waitFor(() =>
      expect(screen.getByRole('link', { name: /Open permit\.pdf/ })).toHaveFocus(),
    );
  });
});
