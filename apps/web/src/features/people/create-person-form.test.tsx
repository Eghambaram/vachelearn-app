import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CreatePersonForm } from './create-person-form';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const ID = (n: number) => `0190f0a0-0000-7000-8000-${String(n).padStart(12, '0')}`;
const SESSION = {
  user: { id: ID(99), email: 'admin@example.test', displayName: 'Admin (Demo)' },
  activeTenant: null,
  support: null,
  csrfToken: 'c'.repeat(32),
  expiresAt: '2026-11-20T10:00:00.000Z',
};
const PUNE = { id: ID(1), label: 'Pune plant (PUN)' };

function api(response: { status: number; body: unknown }) {
  const calls: { path: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const path = url.replace('/api/v1', '');
      if (path === '/auth/me') return new Response(JSON.stringify(SESSION), { status: 200 });
      calls.push({ path, body: init.body ? JSON.parse(String(init.body)) : undefined });
      return new Response(JSON.stringify(response.body), { status: response.status });
    }),
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());
beforeAll(() => {
  // Radix Select needs these in jsdom.
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});

async function fill(user: ReturnType<typeof userEvent.setup>, name: string, email: string) {
  await user.type(screen.getByLabelText(/Full name/), name);
  await user.type(screen.getByLabelText(/Email address/), email);
  await user.click(screen.getByRole('combobox', { name: /Role/ }));
  await user.click(await screen.findByRole('option', { name: 'Learner' }));
  await user.click(screen.getByRole('combobox', { name: /Where/ }));
  await user.click(await screen.findByRole('option', { name: PUNE.label }));
}

describe('CreatePersonForm', () => {
  it('has no password field and focuses the name first', () => {
    render(<CreatePersonForm roles={['learner']} scopeOptions={[PUNE]} wholeOrganisation />);
    expect(screen.getByLabelText(/Full name/)).toHaveFocus();
    expect(document.querySelector('input[type="password"]')).toBeNull();
  });

  it('checks the fields before sending and focuses the first problem', async () => {
    const calls = api({ status: 201, body: {} });
    const user = userEvent.setup();
    render(<CreatePersonForm roles={['learner']} scopeOptions={[PUNE]} wholeOrganisation />);
    await user.click(screen.getByRole('button', { name: 'Add the person' }));
    expect(screen.getByLabelText(/Full name/)).toHaveFocus();
    expect(screen.getByText(/Enter their name/)).toBeInTheDocument();
    expect(screen.getByText('Choose a role.')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('sends name, address, role and branch, then says an email was sent and clears the form', async () => {
    const calls = api({
      status: 201,
      body: { status: 'email_sent', email: 'rekha@example.test' },
    });
    const user = userEvent.setup();
    render(<CreatePersonForm roles={['learner']} scopeOptions={[PUNE]} wholeOrganisation />);
    await fill(user, 'Rekha Menon', 'rekha@example.test');
    await user.click(screen.getByRole('button', { name: 'Add the person' }));
    expect(
      await screen.findByText('An email was sent to finish setting up Rekha Menon.'),
    ).toBeInTheDocument();
    expect(calls).toEqual([
      {
        path: '/people',
        body: {
          displayName: 'Rekha Menon',
          email: 'rekha@example.test',
          role: 'learner',
          branchId: PUNE.id,
        },
      },
    ]);
    await waitFor(() => expect(screen.getByLabelText(/Full name/)).toHaveValue(''));
  });

  it('a Branch Admin is not offered the whole organisation', async () => {
    const user = userEvent.setup();
    render(
      <CreatePersonForm
        roles={['learner', 'instructor']}
        scopeOptions={[PUNE]}
        wholeOrganisation={false}
      />,
    );
    await user.click(screen.getByRole('combobox', { name: /Role/ }));
    await user.click(await screen.findByRole('option', { name: 'Learner' }));
    await user.click(screen.getByRole('combobox', { name: /Where/ }));
    expect(screen.queryByRole('option', { name: 'Whole organisation' })).toBeNull();
    expect(screen.getByRole('option', { name: PUNE.label })).toBeInTheDocument();
  });

  it('an existing member is refused with our sentence, not the server text', async () => {
    api({ status: 409, body: { error: { code: 'ALREADY_MEMBER', message: 'x', requestId: 'r' } } });
    const user = userEvent.setup();
    render(<CreatePersonForm roles={['learner']} scopeOptions={[PUNE]} wholeOrganisation />);
    await fill(user, 'Rekha Menon', 'rekha@example.test');
    await user.click(screen.getByRole('button', { name: 'Add the person' }));
    expect(await screen.findByText(/already a member/)).toBeInTheDocument();
    expect(screen.queryByText(/An email was sent/)).toBeNull();
  });
});
