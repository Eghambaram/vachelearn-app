import { describe, expect, it } from 'vitest';
import type { ApiResult } from '@/lib/api/client';
import {
  catalogErrorMessage,
  courseArrivalNotice,
  courseErrorMessage,
  publishingErrorMessage,
  publishingRefusal,
  withParam,
} from './messages';

type Failure = Extract<ApiResult<unknown>, { ok: false }>;
const failure = (
  status: number,
  code: string,
  fieldErrors?: { field: string; code: string; message: string }[],
): Failure => ({
  ok: false,
  status,
  error: { code, message: 'server text', requestId: 'r', fieldErrors },
});

describe('course admin messages', () => {
  it('category and tag refusals use our sentences, by kind', () => {
    const taken = failure(422, 'VALIDATION_FAILED', [
      { field: 'name', code: 'taken', message: 'x' },
    ]);
    expect(catalogErrorMessage('category')(taken)).toMatch(/already has a category/);
    expect(catalogErrorMessage('tag')(taken)).toMatch(/already has a tag/);
    expect(catalogErrorMessage('tag')(failure(409, 'CONFLICT'))).toMatch(/changed this meanwhile/);
    expect(catalogErrorMessage('category')(failure(404, 'NOT_FOUND'))).toMatch(
      /category is no longer/,
    );
  });

  it.each([
    [
      failure(422, 'VALIDATION_FAILED', [{ field: 'categoryId', code: 'archived', message: 'x' }]),
      /category is archived/,
    ],
    [
      failure(422, 'VALIDATION_FAILED', [{ field: 'categoryId', code: 'not_found', message: 'x' }]),
      /no longer available/,
    ],
    [
      failure(422, 'VALIDATION_FAILED', [{ field: 'tagIds', code: 'archived', message: 'x' }]),
      /archived tag/,
    ],
    [
      failure(422, 'VALIDATION_FAILED', [{ field: 'title', code: 'too_small', message: 'x' }]),
      /3 to 120/,
    ],
    [failure(409, 'CONFLICT'), /not saved/],
    [failure(409, 'COURSE_ARCHIVED'), /archived/],
    [failure(403, 'FORBIDDEN'), /permission/],
  ])('course refusal %#', (result, expected) => {
    expect(courseErrorMessage(result)).toMatch(expected);
    expect(courseErrorMessage(result)).not.toContain('server text');
  });

  it.each([
    [
      failure(422, 'VALIDATION_FAILED', [
        { field: 'lessons.x', code: 'lesson_text_missing', message: 'x' },
      ]),
      /draft changed and is not ready/,
    ],
    [failure(409, 'VERSION_PUBLISHED'), /already published/],
    [failure(409, 'DRAFT_EXISTS'), /already has a draft/],
    [failure(409, 'NEVER_PUBLISHED'), /Archive it instead/],
    [failure(409, 'INVALID_STATE'), /status changed/],
    [failure(409, 'CONFLICT'), /changed this draft meanwhile/],
    [failure(409, 'COURSE_ARCHIVED'), /archived/],
    [failure(403, 'SUPPORT_READ_ONLY'), /read-only/],
  ])('publishing refusal %#', (result, expected) => {
    expect(publishingErrorMessage(result)).toMatch(expected);
    expect(publishingErrorMessage(result)).not.toContain('server text');
  });

  it('page-changing refusals reload the page with ?refused=; others stay in place', () => {
    expect(publishingRefusal(failure(409, 'VERSION_PUBLISHED'))).toBe('version-published');
    expect(publishingRefusal(failure(409, 'DRAFT_EXISTS'))).toBe('draft-exists');
    expect(
      publishingRefusal(
        failure(422, 'VALIDATION_FAILED', [
          { field: 'summary', code: 'summary_required', message: 'x' },
        ]),
      ),
    ).toBe('issues');
    // A refused note is the form's own error, not a page reload.
    expect(
      publishingRefusal(
        failure(422, 'VALIDATION_FAILED', [{ field: 'note', code: 'too_big', message: 'x' }]),
      ),
    ).toBeNull();
    expect(publishingRefusal(failure(403, 'SUPPORT_READ_ONLY'))).toBeNull();
  });

  it('adds a parameter to an address with or without a query', () => {
    expect(withParam('/a/preview', 'notice', 'draft-started')).toBe(
      '/a/preview?notice=draft-started',
    );
    expect(withParam('/a/preview?lesson=x', 'notice', 'draft-started')).toBe(
      '/a/preview?lesson=x&notice=draft-started',
    );
  });

  describe('arrival notices are shown only while still true', () => {
    const published = { status: 'published' as const, publishedVersion: 2, draft: null };
    const withDraft = { ...published, draft: {} };
    const archived = { status: 'archived' as const, publishedVersion: 2, draft: null };
    it.each([
      [{ notice: 'published' }, published, 'Version 2 is published.'],
      [{ notice: 'published' }, withDraft, null],
      [{ notice: 'discarded' }, published, 'Draft discarded. The course is back to version 2.'],
      [{ notice: 'archived' }, archived, 'Course archived.'],
      [{ notice: 'archived' }, published, null],
      [{ notice: 'restored' }, published, 'Course restored.'],
      [{ notice: 'restored' }, archived, null],
      [{ notice: 'draft-started' }, withDraft, /new draft is open/],
      [{ notice: 'draft-started' }, published, null],
      [{ notice: ['published', 'x'] }, published, null],
      [{ notice: 'nonsense' }, published, null],
    ])('%o on %o', (query, course, expected) => {
      const shown = courseArrivalNotice(query, course);
      if (expected === null) expect(shown).toBeNull();
      else {
        expect(shown?.tone).toBe('success');
        expect(shown?.message).toMatch(expected);
      }
    });

    it('a refusal is shown as an error; an unknown refusal is ignored', () => {
      expect(courseArrivalNotice({ refused: 'version-published' }, published)).toEqual({
        tone: 'danger',
        message: expect.stringMatching(/already published/),
      });
      expect(courseArrivalNotice({ refused: '<script>' }, published)).toBeNull();
    });
  });
});
