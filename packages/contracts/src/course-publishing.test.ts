import { describe, expect, it } from 'vitest';
import {
  coursePublishIssues,
  CourseVersionSummary,
  PublishVersionBody,
  type PublishCheckInput,
} from './course-publishing';

const M1 = '0194d2a0-0000-7000-8000-000000000001';
const M2 = '0194d2a0-0000-7000-8000-000000000002';
const L1 = '0194d2a0-0000-7000-8000-000000000011';
const L2 = '0194d2a0-0000-7000-8000-000000000012';

type Lesson = PublishCheckInput['modules'][number]['lessons'][number];
const lesson = (over: Partial<Lesson> = {}): Lesson => ({
  id: L1,
  type: 'text',
  required: true,
  hasBody: true,
  url: null,
  assetStatus: null,
  ...over,
});

function draft(over: Partial<PublishCheckInput> = {}): PublishCheckInput {
  return {
    summary: 'Isolate energy before work',
    categoryId: '0194d2a0-0000-7000-8000-0000000000c1',
    objectives: ['Apply a lock'],
    modules: [{ id: M1, lessons: [lesson()] }],
    ...over,
  };
}

const codes = (d: PublishCheckInput) => coursePublishIssues(d).map((i) => i.code);

describe('coursePublishIssues (D-140)', () => {
  it('a complete draft has no issues', () => {
    expect(coursePublishIssues(draft())).toEqual([]);
  });

  it('requires a summary, a category and an objective (blank counts as missing)', () => {
    expect(
      coursePublishIssues(draft({ summary: '  ', categoryId: null, objectives: [' '] })),
    ).toEqual([
      { code: 'summary_required', field: 'summary' },
      { code: 'category_required', field: 'categoryId' },
      { code: 'objective_required', field: 'objectives' },
    ]);
    expect(codes(draft({ summary: null }))).toEqual(['summary_required']);
  });

  it('requires at least one lesson, and nothing about required lessons is reported then', () => {
    expect(codes(draft({ modules: [] }))).toEqual(['lesson_required']);
    expect(coursePublishIssues(draft({ modules: [{ id: M1, lessons: [] }] }))).toEqual([
      { code: 'lesson_required', field: 'modules' },
      { code: 'empty_module', field: `modules.${M1}`, moduleId: M1 },
    ]);
  });

  it('names each empty module', () => {
    const d = draft({
      modules: [
        { id: M1, lessons: [lesson()] },
        { id: M2, lessons: [] },
      ],
    });
    expect(coursePublishIssues(d)).toEqual([
      { code: 'empty_module', field: `modules.${M2}`, moduleId: M2 },
    ]);
  });

  it('needs at least one required lesson', () => {
    expect(codes(draft({ modules: [{ id: M1, lessons: [lesson({ required: false })] }] }))).toEqual(
      ['required_lesson_needed'],
    );
  });

  it.each<[Partial<Lesson>, string | null]>([
    [{ type: 'text', hasBody: false }, 'lesson_text_missing'],
    [{ type: 'link', url: null }, 'lesson_url_missing'],
    [{ type: 'link', url: 'https://example.org/guide' }, null],
    [{ type: 'video', assetStatus: null }, 'lesson_file_missing'],
    [{ type: 'video', assetStatus: 'processing' }, 'lesson_file_processing'],
    [{ type: 'document', assetStatus: 'failed' }, 'lesson_file_failed'],
    [{ type: 'document', assetStatus: 'ready' }, null],
    [{ type: 'assessment' }, 'quiz_not_available'],
  ])('lesson %o → %s', (over, code) => {
    const issues = coursePublishIssues(draft({ modules: [{ id: M1, lessons: [lesson(over)] }] }));
    expect(issues).toEqual(
      code ? [{ code, field: `lessons.${L1}`, moduleId: M1, lessonId: L1 }] : [],
    );
  });

  it('lists lesson problems in course order after the basics', () => {
    const d = draft({
      summary: null,
      modules: [
        { id: M1, lessons: [lesson({ id: L1, type: 'link' })] },
        { id: M2, lessons: [lesson({ id: L2, type: 'text', hasBody: false })] },
      ],
    });
    expect(coursePublishIssues(d).map((i) => i.field)).toEqual([
      'summary',
      `lessons.${L1}`,
      `lessons.${L2}`,
    ]);
  });
});

describe('publish contracts', () => {
  it('the note is optional, trimmed, single-line and at most 500 characters', () => {
    expect(PublishVersionBody.parse({ version: 3 })).toEqual({ version: 3 });
    expect(PublishVersionBody.parse({ version: 3, note: '  New video  ' }).note).toBe('New video');
    expect(PublishVersionBody.safeParse({ version: 3, note: 'a'.repeat(501) }).success).toBe(false);
    expect(PublishVersionBody.safeParse({ version: 3, note: 'line\nbreak' }).success).toBe(false);
    expect(PublishVersionBody.safeParse({ version: 3, status: 'published' }).success).toBe(false);
  });

  it('a version summary carries its number, publisher and whether it is current', () => {
    const v = CourseVersionSummary.parse({
      id: L1,
      versionNumber: 2,
      title: 'Lockout tagout',
      publishedAt: '2026-11-27T06:00:00.000Z',
      publishedBy: { displayName: 'Asha' },
      note: null,
      current: true,
    });
    expect(v.current).toBe(true);
  });
});
