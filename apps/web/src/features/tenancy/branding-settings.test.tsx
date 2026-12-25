import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BrandingView } from '@vachelearn/contracts';
import { BrandingSettings } from './branding-settings';
import { brandingErrorMessage, logoUploadMessage } from './messages';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

const ID = (n: number) => `0190f0a0-0000-7000-8000-${String(n).padStart(12, '0')}`;
const ORG = 'Acme Plant (Demo)';

const branding = (over: Partial<BrandingView> = {}): BrandingView => ({
  primaryColor: null,
  logo: null,
  version: 4,
  updatedAt: null,
  ...over,
});

const SESSION = {
  user: { id: ID(99), email: 'admin@example.test', displayName: 'Admin (Demo)' },
  activeTenant: null,
  support: null,
  csrfToken: 'c'.repeat(32),
  expiresAt: '2026-12-04T10:00:00.000Z',
};

/** A fetch stub answering by path prefix and method; records each call. */
function api(routes: [string, string, { status: number; body?: unknown }][]) {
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
            ? 'form'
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
  refresh.mockReset();
});

const failure = (code: string, field?: { field: string; code: string }) => ({
  status: 422,
  body: {
    error: {
      code,
      message: 'server text',
      requestId: 'r',
      fieldErrors: field ? [{ ...field, message: 'server text' }] : undefined,
    },
  },
});

describe('BrandingSettings — colour', () => {
  it('shows the contrast against white as the admin types, with the nearest passing shade', async () => {
    const user = userEvent.setup();
    render(<BrandingSettings branding={branding()} orgName={ORG} editable />);
    expect(screen.getByText('VacheLearn’s colour')).toBeInTheDocument();
    const field = screen.getByLabelText('Primary colour');
    await user.type(field, '#1d9f73');
    expect(screen.getByText(/Contrast against white: 3\.\d\d:1\./)).toBeInTheDocument();
    expect(screen.getByText(/Too low: it needs at least 4\.5:1/)).toBeInTheDocument();
    // A failing colour is never previewed with text on it.
    expect(screen.queryByText('Start course')).not.toBeInTheDocument();
    const use = screen.getByRole('button', { name: /^Use #[0-9a-f]{6}$/ });
    await user.click(use);
    expect((field as HTMLInputElement).value).toMatch(/^#[0-9a-f]{6}$/);
    expect(screen.getByText(/Passes: readable as text/)).toBeInTheDocument();
    expect(screen.getByText('Start course')).toBeInTheDocument();
  });

  it('a half-typed colour is not shown as VacheLearn’s colour; a pasted colour without # is accepted', async () => {
    const user = userEvent.setup();
    render(<BrandingSettings branding={branding()} orgName={ORG} editable />);
    const field = screen.getByLabelText('Primary colour');
    await user.type(field, '#0f6e5');
    expect(screen.getByText('Not a complete hex colour yet.')).toBeInTheDocument();
    expect(screen.queryByText('VacheLearn’s colour')).not.toBeInTheDocument();
    await user.clear(field);
    await user.click(field);
    await user.paste(' 0F6E56 ');
    expect(screen.getByText(/Passes: readable as text/)).toBeInTheDocument();
  });

  it('the result is announced once after a pause, from a region that is always there', async () => {
    const user = userEvent.setup();
    render(<BrandingSettings branding={branding()} orgName={ORG} editable />);
    const region = screen.getAllByRole('status').find((el) => el.classList.contains('sr-only'))!;
    expect(region).toBeEmptyDOMElement();
    await user.type(screen.getByLabelText('Primary colour'), '#1d9f73');
    await vi.waitFor(() => expect(region).toHaveTextContent(/Too low.*nearest darker shade/));
  });

  it('a button that removes itself leaves the keyboard on the colour field', async () => {
    const user = userEvent.setup();
    render(<BrandingSettings branding={branding()} orgName={ORG} editable />);
    const field = screen.getByLabelText('Primary colour');
    await user.type(field, '#1d9f73');
    await user.click(screen.getByRole('button', { name: /^Use #[0-9a-f]{6}$/ }));
    expect(field).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Use VacheLearn’s colour' }));
    expect(field).toHaveFocus();
    expect(field).toHaveValue('');
  });

  it('a failing colour is not sent: the field says why and suggests a shade', async () => {
    const user = userEvent.setup();
    const calls = api([['GET', '/auth/me', { status: 200, body: SESSION }]]);
    render(<BrandingSettings branding={branding()} orgName={ORG} editable />);
    await user.type(screen.getByLabelText('Primary colour'), '#ed9e27');
    await user.click(screen.getByRole('button', { name: 'Save branding' }));
    const field = screen.getByLabelText('Primary colour');
    expect(field).toHaveFocus();
    expect(field).toHaveAccessibleDescription(
      /needs at least 4\.5:1\. Use the suggested shade #[0-9a-f]{6}/,
    );
    expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(0);
  });

  it('an invalid colour is refused on the field', async () => {
    const user = userEvent.setup();
    render(<BrandingSettings branding={branding()} orgName={ORG} editable />);
    await user.type(screen.getByLabelText('Primary colour'), 'green');
    await user.click(screen.getByRole('button', { name: 'Save branding' }));
    expect(screen.getByLabelText('Primary colour')).toHaveAccessibleDescription(
      /Enter a hex colour such as #0f6e56/,
    );
  });

  it('saves only what changed, with the version read, as lower-case #rrggbb', async () => {
    const user = userEvent.setup();
    const calls = api([
      ['GET', '/auth/me', { status: 200, body: SESSION }],
      [
        'PATCH',
        '/tenant/branding',
        { status: 200, body: branding({ primaryColor: '#0f6e56', version: 5 }) },
      ],
    ]);
    render(<BrandingSettings branding={branding()} orgName={ORG} editable />);
    await user.type(screen.getByLabelText('Primary colour'), '#0F6E56');
    await user.click(screen.getByRole('button', { name: 'Save branding' }));
    expect(await screen.findByText('Branding saved.')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
      version: 4,
      primaryColor: '#0f6e56',
    });
    expect(refresh).toHaveBeenCalled();
  });

  it('"Use VacheLearn’s colour" clears it; saving sends null', async () => {
    const user = userEvent.setup();
    const calls = api([
      ['GET', '/auth/me', { status: 200, body: SESSION }],
      ['PATCH', '/tenant/branding', { status: 200, body: branding({ version: 5 }) }],
    ]);
    render(
      <BrandingSettings branding={branding({ primaryColor: '#0f6e56' })} orgName={ORG} editable />,
    );
    await user.click(screen.getByRole('button', { name: 'Use VacheLearn’s colour' }));
    await user.click(screen.getByRole('button', { name: 'Save branding' }));
    expect(await screen.findByText('Branding saved.')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
      version: 4,
      primaryColor: null,
    });
  });

  it('nothing changed: says so and sends nothing', async () => {
    const user = userEvent.setup();
    const calls = api([]);
    render(<BrandingSettings branding={branding()} orgName={ORG} editable />);
    await user.click(screen.getByRole('button', { name: 'Save branding' }));
    expect(screen.getByText('Nothing has changed.')).toHaveAttribute('role', 'status');
    expect(calls).toHaveLength(0);
  });

  it('someone else saved first: the conflict is explained and Reload re-reads the page', async () => {
    const user = userEvent.setup();
    api([
      ['GET', '/auth/me', { status: 200, body: SESSION }],
      [
        'PATCH',
        '/tenant/branding',
        {
          status: 409,
          body: { error: { code: 'CONFLICT', message: 'server text', requestId: 'r' } },
        },
      ],
    ]);
    render(<BrandingSettings branding={branding()} orgName={ORG} editable />);
    await user.type(screen.getByLabelText('Primary colour'), '#0f6e56');
    await user.click(screen.getByRole('button', { name: 'Save branding' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Someone else changed the branding/);
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    expect(refresh).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Reload' })).not.toBeInTheDocument();
  });

  it('a server low_contrast refusal lands on the field with our sentence', async () => {
    const user = userEvent.setup();
    api([
      ['GET', '/auth/me', { status: 200, body: SESSION }],
      [
        'PATCH',
        '/tenant/branding',
        failure('VALIDATION_FAILED', { field: 'primaryColor', code: 'low_contrast' }),
      ],
    ]);
    render(<BrandingSettings branding={branding()} orgName={ORG} editable />);
    // Passes on this side; a refusal from the server still lands on the field.
    await user.type(screen.getByLabelText('Primary colour'), '#0f6e56');
    await user.click(screen.getByRole('button', { name: 'Save branding' }));
    const field = screen.getByLabelText('Primary colour');
    await vi.waitFor(() => expect(field).toHaveFocus());
    expect(field).toHaveAccessibleDescription(/needs at least 4\.5:1/);
    expect(screen.queryByText('server text')).not.toBeInTheDocument();
  });
});

describe('BrandingSettings — logo', () => {
  it('uploads a logo, shows it as not saved yet, and saves it with the form', async () => {
    const user = userEvent.setup();
    const calls = api([
      ['GET', '/auth/me', { status: 200, body: SESSION }],
      [
        'POST',
        '/tenant/branding/logo',
        {
          status: 201,
          body: {
            id: ID(7),
            kind: 'image',
            purpose: 'tenant_logo',
            status: 'ready',
            fileName: 'acme.png',
            contentType: 'image/png',
            sizeBytes: 1200,
            sha256: 'a'.repeat(64),
            scanStatus: 'not_scanned',
            failureReason: null,
            createdAt: '2026-12-04T08:00:00.000Z',
            readyAt: '2026-12-04T08:00:00.000Z',
            contentItemId: null,
          },
        },
      ],
      [
        'PATCH',
        '/tenant/branding',
        {
          status: 200,
          body: branding({
            logo: { assetId: ID(7), fileName: 'acme.png', contentType: 'image/png' },
            version: 5,
          }),
        },
      ],
    ]);
    render(<BrandingSettings branding={branding()} orgName={ORG} editable />);
    expect(screen.getByText('No logo')).toBeInTheDocument();
    await user.upload(
      screen.getByLabelText('Upload a logo'),
      new File(['png'], 'acme.png', { type: 'image/png' }),
    );
    expect(await screen.findByText(/New logo: acme\.png \(not saved yet\)\./)).toBeInTheDocument();
    // Not saved yet: shown through the asset route, which checks access.
    expect(screen.getByRole('img', { name: `Logo of ${ORG}` })).toHaveAttribute(
      'src',
      `/api/v1/assets/${ID(7)}/content`,
    );
    await user.click(screen.getByRole('button', { name: 'Save branding' }));
    expect(await screen.findByText('Branding saved.')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
      version: 4,
      logoAssetId: ID(7),
    });
  });

  it('a wrong file type is refused on the field, in our words', async () => {
    const user = userEvent.setup();
    api([
      ['GET', '/auth/me', { status: 200, body: SESSION }],
      [
        'POST',
        '/tenant/branding/logo',
        failure('VALIDATION_FAILED', { field: 'file', code: 'type_not_allowed' }),
      ],
    ]);
    render(<BrandingSettings branding={branding()} orgName={ORG} editable />);
    const input = screen.getByLabelText('Upload a logo');
    await user.upload(input, new File(['x'], 'logo.png', { type: 'image/png' }));
    await vi.waitFor(() =>
      expect(input).toHaveAccessibleDescription(/not a PNG, JPEG or WebP image/),
    );
    expect(input).toHaveFocus();
  });

  it('the saved logo is shown through the branding route; Remove logo saves null', async () => {
    const user = userEvent.setup();
    const calls = api([
      ['GET', '/auth/me', { status: 200, body: SESSION }],
      ['PATCH', '/tenant/branding', { status: 200, body: branding({ version: 5 }) }],
    ]);
    const saved = branding({
      logo: { assetId: ID(7), fileName: 'acme.png', contentType: 'image/png' },
    });
    render(<BrandingSettings branding={saved} orgName={ORG} editable />);
    expect(screen.getByRole('img', { name: `Logo of ${ORG}` })).toHaveAttribute(
      'src',
      `/api/v1/tenant/branding/logo?v=${ID(7)}`,
    );
    expect(screen.getByText('Current logo: acme.png')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove logo' }));
    expect(screen.getByText('Logo removed (not saved yet).')).toBeInTheDocument();
    // The button went with the logo: focus stays on the file picker.
    expect(screen.getByLabelText('Upload a logo')).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Save branding' }));
    expect(await screen.findByText('Branding saved.')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
      version: 4,
      logoAssetId: null,
    });
  });
});

describe('BrandingSettings — broken image', () => {
  it('a logo that cannot be loaded says so instead of a broken image', async () => {
    const saved = branding({
      logo: { assetId: ID(7), fileName: 'acme.png', contentType: 'image/png' },
    });
    render(<BrandingSettings branding={saved} orgName={ORG} editable />);
    const img = screen.getByRole('img', { name: `Logo of ${ORG}` });
    img.dispatchEvent(new Event('error'));
    expect(
      await screen.findByText('The logo could not be shown. Upload it again.'),
    ).toBeInTheDocument();
  });
});

describe('BrandingSettings — readers', () => {
  it('see the saved logo and colour without controls', () => {
    render(
      <BrandingSettings
        branding={branding({
          primaryColor: '#0f6e56',
          logo: { assetId: ID(7), fileName: null, contentType: 'image/png' },
        })}
        orgName={ORG}
        editable={false}
      />,
    );
    expect(screen.getByText('Only a Tenant Admin can change branding.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: `Logo of ${ORG}` })).toBeInTheDocument();
    expect(screen.getByText('#0f6e56')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('a support session is told why it is read-only', () => {
    render(<BrandingSettings branding={branding()} orgName={ORG} editable={false} support />);
    expect(screen.getByText('Support sessions are read-only.')).toBeInTheDocument();
    expect(screen.queryByText('Only a Tenant Admin can change branding.')).not.toBeInTheDocument();
  });
});

describe('branding messages', () => {
  const r = (status: number, code: string, field?: { field: string; code: string }) => ({
    ok: false as const,
    status,
    error: {
      code,
      message: 'server text',
      requestId: 'r',
      fieldErrors: field ? [{ ...field, message: 'x' }] : undefined,
    },
  });
  it.each([
    [brandingErrorMessage(r(409, 'CONFLICT')), /Someone else changed the branding/],
    [brandingErrorMessage(r(403, 'SUPPORT_READ_ONLY')), /read-only/],
    [brandingErrorMessage(r(403, 'FORBIDDEN')), /permission to change branding/],
    [logoUploadMessage(r(422, 'VALIDATION_FAILED', { field: 'file', code: 'too_large' })), /5 MB/],
    [logoUploadMessage(r(422, 'VALIDATION_FAILED', { field: 'file', code: 'empty' })), /empty/],
  ])('message %#', (text, expected) => {
    expect(text).toMatch(expected);
    expect(text).not.toContain('server text');
  });
});
