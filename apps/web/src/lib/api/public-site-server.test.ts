import { getPublicTheme } from './public-site-server';

/* D-152: the public site's theme comes only from a valid API answer; everything else falls back to VacheLearn's. */

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const answer = (status: number, body: unknown) =>
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));

describe('getPublicTheme (D-152)', () => {
  it('turns the organisation colour into a theme, asking only for this slug without a cookie', async () => {
    answer(200, { primaryColor: '#2563eb' });
    expect(await getPublicTheme('demo-manufacturing')).toEqual({
      primary: '#2563eb',
      primaryHover: '#1f54c8',
      sidebar: '#112d6a',
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/public\/sites\/demo-manufacturing\/branding$/);
    expect(init.headers).toBeUndefined();
  });

  it.each([
    ['no colour saved', 200, { primaryColor: null }],
    [
      'not a public tenant',
      404,
      { error: { code: 'NOT_FOUND', message: 'Not found', requestId: 'r' } },
    ],
    ['a value that is not #rrggbb', 200, { primaryColor: 'red;}body{display:none' }],
    ['extra fields', 200, { primaryColor: '#2563eb', tenantId: 'x' }],
  ])('uses VacheLearn’s colours for %s', async (_case, status, body) => {
    answer(status, body);
    expect(await getPublicTheme('demo-manufacturing')).toBeNull();
  });

  it('uses VacheLearn’s colours when the API cannot be reached', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    expect(await getPublicTheme('demo-manufacturing')).toBeNull();
  });

  it('encodes the slug into the path', async () => {
    answer(404, {});
    await getPublicTheme('../auth/me');
    expect(fetchMock.mock.calls[0]![0]).toContain('/public/sites/..%2Fauth%2Fme/branding');
  });
});
