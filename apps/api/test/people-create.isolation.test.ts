import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { PrismaClient } from '../generated/prisma/client';
import { hashPassword } from '../src/auth/passwords';
import { JobsService } from '../src/jobs/jobs.service';
import { createTestApp, LogCapture, WEB } from './app';
import { resetDatabase, testPrisma } from './db';
import { realActors, TEST_PASSWORD } from './sessions';
import { buildTwoTenants, emailOf, type TwoTenants } from './two-tenants';

/*
 * Create user (D-157): `POST /api/v1/people` through real sessions on the two-tenant fixture. A new address gets an
 * account, membership, branch and role now plus a set-password email; an address with an account gets an invitation
 * instead, and both answers look the same. Inviting rules apply (matrix `invitation.create`, D-115, D-118).
 */

const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:58025';
const SMTP_PORT = process.env.MAILPIT_SMTP_PORT ?? '51025';
const NEW_PASSWORD = 'a long and private passphrase';

const logs = new LogCapture();
let app: INestApplication;
let db: PrismaClient;
let actors: ReturnType<typeof realActors>;
let f: TwoTenants;
let seq = 0;

beforeAll(async () => {
  ({ app } = await createTestApp({
    env: { EMAIL_PROVIDER: 'smtp', SMTP_HOST: '127.0.0.1', SMTP_PORT },
    logs,
  }));
  db = testPrisma();
  actors = realActors(app, db, await hashPassword(TEST_PASSWORD));
});
beforeEach(async () => {
  await resetDatabase(db);
  f = await buildTwoTenants(db, actors);
  logs.lines.length = 0;
});
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

const http = () => request(app.getHttpServer());
const runJobs = () => app.get(JobsService).runDue('test-worker');
const fresh = () => `created-${Date.now().toString(36)}-${++seq}@example.test`;
const as = (person: Parameters<typeof emailOf>[0]) => actors.signIn(emailOf(person));

async function create(person: Parameters<typeof emailOf>[0], body: Record<string, unknown>) {
  return (await as(person)).post('/api/v1/people', {
    displayName: 'Rekha Menon (Demo)',
    role: 'learner',
    branchId: f.branch.A1,
    ...body,
  });
}

/** Paths and tokens of the emails Mailpit received for an address, newest first. */
async function inbox(email: string) {
  const res = await fetch(
    `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`,
  );
  const { messages } = (await res.json()) as { messages: { ID: string }[] };
  return Promise.all(
    messages.map(async (m) => {
      const body = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${m.ID}`)).json()) as {
        Text: string;
      };
      const match = /\/(set-password|accept-invite)#token=([A-Za-z0-9_-]{43})/.exec(body.Text);
      return { path: match?.[1], token: match?.[2] };
    }),
  );
}

describe('creating a person (D-157)', () => {
  it('a new address: account, membership, branch and role now; set-password email; then sign in', async () => {
    const email = fresh();
    const res = await create('adminA', { email, role: 'instructor' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ status: 'email_sent', email });

    const user = await db.user.findUniqueOrThrow({
      where: { email },
      include: {
        credential: true,
        memberships: { include: { branches: true, roleAssignments: true } },
      },
    });
    expect(user.displayName).toBe('Rekha Menon (Demo)');
    expect(user.credential).toBeNull();
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.memberships).toHaveLength(1);
    const m = user.memberships[0]!;
    expect(m.tenantId).toBe(f.tenant.A);
    expect(m.primaryBranchId).toBe(f.branch.A1);
    expect(m.branches.map((b) => b.branchId)).toEqual([f.branch.A1]);
    expect(m.roleAssignments.map((r) => [r.role, r.branchId])).toEqual([
      ['instructor', f.branch.A1],
    ]);
    expect(await db.invitation.count()).toBe(0);
    const actions = await db.auditEvent.findMany({
      where: { entityId: { in: [user.id, m.id, ...m.roleAssignments.map((r) => r.id)] } },
      select: { action: true, actorUserId: true, requestId: true, tenantId: true },
    });
    expect(actions.map((e) => e.action).sort()).toEqual(
      ['membership.branch_added', 'membership.created', 'role.assigned', 'user.created'].sort(),
    );
    expect(new Set(actions.map((e) => e.actorUserId))).toEqual(new Set([f.user.adminA]));
    // One request, recorded in tenant A's log (user.created too, so the tenant sees who made the account).
    expect(new Set(actions.map((e) => e.requestId)).size).toBe(1);
    expect(actions.every((e) => e.requestId !== null && e.tenantId === f.tenant.A)).toBe(true);

    await runJobs();
    const [mail] = await inbox(email);
    expect(mail?.path).toBe('set-password');
    expect(logs.lines.join('\n')).not.toContain(mail!.token!);
    const set = await http()
      .post('/api/v1/auth/password/set')
      .set('origin', WEB)
      .send({ token: mail!.token, password: NEW_PASSWORD });
    expect(set.status).toBeLessThan(300);
    const login = await http()
      .post('/api/v1/auth/login')
      .set('origin', WEB)
      .send({ email, password: NEW_PASSWORD });
    expect(login.status).toBe(200);
  });

  it('an address with an account elsewhere gets an invitation, with the same answer', async () => {
    const other = await create('adminA', { email: emailOf('learnerB1') });
    const brandNew = await create('adminA', { email: fresh() });
    expect(other.status).toBe(brandNew.status);
    expect(Object.keys(other.body).sort()).toEqual(Object.keys(brandNew.body).sort());
    expect(other.body.status).toBe('email_sent');
    // Not added to tenant A without agreeing: only an invitation exists.
    expect(
      await db.membership.count({ where: { userId: f.user.learnerB1, tenantId: f.tenant.A } }),
    ).toBe(0);
    const inv = await db.invitation.findFirstOrThrow({ where: { email: emailOf('learnerB1') } });
    expect(inv).toMatchObject({ tenantId: f.tenant.A, status: 'pending', role: 'learner' });
    // The display name typed by the admin never renames an existing account (D-105).
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: f.user.learnerB1 } })).displayName,
    ).not.toBe('Rekha Menon (Demo)');
    expect(await db.user.count({ where: { email: emailOf('learnerB1') } })).toBe(1);
    expect(await db.job.count({ where: { type: 'email.password_link' } })).toBe(1); // the fresh one only
    await runJobs();
    // The fixture address is reused across runs, so Mailpit may hold older mail: check the newest.
    expect((await inbox(emailOf('learnerB1')))[0]?.path).toBe('accept-invite');
  });

  it('platform staff or a closed account: same answer, an invitation that is never sent (D-118)', async () => {
    const res = await create('adminA', { email: emailOf('staff'), branchId: null });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('email_sent');
    expect(await db.membership.count({ where: { userId: f.user.staff } })).toBe(0);
    expect(await db.invitation.count({ where: { email: emailOf('staff') } })).toBe(1);
  });

  it('refuses an existing member of this tenant (D-115)', async () => {
    const res = await create('adminA', { email: emailOf('learnerA1') });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ALREADY_MEMBER');
  });

  it('refuses an address with a live pending invitation', async () => {
    const email = fresh();
    const admin = await as('adminA');
    expect(
      (await admin.post('/api/v1/invitations', { email, role: 'learner', branchId: null })).status,
    ).toBe(201);
    const res = await create('adminA', { email });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVITATION_PENDING');
    expect(await db.user.count({ where: { email } })).toBe(0);
  });

  it('the same new address created twice at once makes one account', async () => {
    const email = fresh();
    const admin = await as('adminA');
    const body = { displayName: 'Twice (Demo)', email, role: 'learner', branchId: f.branch.A1 };
    const [a, b] = await Promise.all([
      admin.post('/api/v1/people', body),
      admin.post('/api/v1/people', body),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await db.user.count({ where: { email } })).toBe(1);
    expect(await db.membership.count({ where: { user: { email } } })).toBe(1);
  });

  it('a Branch Admin creates Learners and Instructors on its own branch only', async () => {
    expect((await create('baA1', { email: fresh(), role: 'instructor' })).status).toBe(201);
    expect((await create('baA1', { email: fresh(), branchId: f.branch.A2 })).status).toBe(404);
    expect((await create('baA1', { email: fresh(), role: 'learning_manager' })).status).toBe(403);
    expect((await create('baA1', { email: fresh(), branchId: null })).status).toBe(422);
    expect(await db.user.count({ where: { email: { startsWith: 'created-' } } })).toBe(1);
  });

  it('branch admin of A1 and tenant admin of A cannot create people on tenant B branch B1', async () => {
    for (const person of ['baA1', 'adminA'] as const) {
      const res = await create(person, { email: fresh(), branchId: f.branch.B1 });
      expect(res.status).toBe(404);
    }
    expect(await db.user.count({ where: { email: { startsWith: 'created-' } } })).toBe(0);
  });

  it('roles without invitation.create are refused (deny by default)', async () => {
    for (const person of ['lmA', 'cvA', 'insA1', 'learnerA1'] as const) {
      expect((await create(person, { email: fresh() })).status).toBe(403);
    }
    expect(await db.user.count({ where: { email: { startsWith: 'created-' } } })).toBe(0);
  });

  it('validates the body and never accepts a tenant id or a password', async () => {
    for (const body of [
      { email: fresh(), displayName: '' },
      { email: fresh(), displayName: 'Bad‮Name' },
      { email: 'not-an-email' },
      { email: fresh(), role: 'platform_super_admin' },
      { email: fresh(), role: 'branch_admin', branchId: null },
      { email: fresh(), role: 'tenant_admin', branchId: f.branch.A1 },
      { email: fresh(), tenantId: f.tenant.B },
      { email: fresh(), password: NEW_PASSWORD },
    ]) {
      expect((await create('adminA', body)).status, JSON.stringify(body)).toBe(422);
    }
    expect(await db.user.count({ where: { email: { startsWith: 'created-' } } })).toBe(0);
  });

  it('a new person appears in the People list, and their details say not yet verified', async () => {
    const email = fresh();
    await create('adminA', { email });
    const admin = await as('adminA');
    const list = await admin.get('/api/v1/people').query({ search: email });
    expect(list.status).toBe(200);
    const row = (list.body.data as { email: string; membershipId: string }[]).find(
      (p) => p.email === email,
    );
    expect(row).toBeDefined();
    const detail = await admin.get(`/api/v1/people/${row!.membershipId}`);
    expect(detail.body.accountVerified).toBe(false);
    // Tenant B never sees the person.
    const other = await (await as('adminB')).get(`/api/v1/people/${row!.membershipId}`);
    expect(other.status).toBe(404);
  });

  it('a deactivated branch in the same tenant is 404 and creates nothing', async () => {
    await db.branch.update({
      where: { id: f.branch.A2 },
      data: { status: 'inactive', deactivatedAt: new Date(), deactivatedReason: 'Closed (test)' },
    });
    const res = await create('adminA', { email: fresh(), branchId: f.branch.A2 });
    expect(res.status).toBe(404);
    expect(await db.user.count({ where: { email: { startsWith: 'created-' } } })).toBe(0);
  });

  it('branch admin of A1 cannot replace an expired tenant-wide invitation; a Tenant Admin can, audited', async () => {
    const email = fresh();
    const admin = await as('adminA');
    const sent = await admin.post('/api/v1/invitations', {
      email,
      role: 'learner',
      branchId: null,
    });
    await db.$executeRaw`UPDATE invitations SET expires_at = created_at + interval '1 millisecond' WHERE id = ${sent.body.id}::uuid`;
    const ba = await create('baA1', { email });
    expect(ba.status).toBe(409);
    expect((await db.invitation.findUniqueOrThrow({ where: { id: sent.body.id } })).status).toBe(
      'pending',
    );
    const ta = await create('adminA', { email });
    expect(ta.status).toBe(201);
    expect((await db.invitation.findUniqueOrThrow({ where: { id: sent.body.id } })).status).toBe(
      'revoked',
    );
    expect(
      await db.auditEvent.count({
        where: { action: 'invitation.revoked', entityId: sent.body.id },
      }),
    ).toBe(1);
    expect(await db.user.count({ where: { email } })).toBe(1);
  });

  it('the same new address created in tenant A and tenant B at once: one account, one member, one invitation', async () => {
    const email = fresh();
    const [a, b] = await Promise.all([
      create('adminA', { email, branchId: null }),
      (await as('adminB')).post('/api/v1/people', {
        displayName: 'Both (Demo)',
        email,
        role: 'learner',
        branchId: null,
      }),
    ]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(await db.user.count({ where: { email } })).toBe(1);
    expect(await db.membership.count({ where: { user: { email } } })).toBe(1);
    expect(await db.invitation.count({ where: { email } })).toBe(1);
  });

  it('an admin of a suspended tenant cannot create people (403 TENANT_SUSPENDED)', async () => {
    const admin = await as('adminA');
    await db.tenant.update({
      where: { id: f.tenant.A },
      data: { status: 'suspended', suspendedAt: new Date(), suspendedReason: 'test' },
    });
    const res = await admin.post('/api/v1/people', {
      displayName: 'Late (Demo)',
      email: fresh(),
      role: 'learner',
      branchId: null,
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('TENANT_SUSPENDED');
    expect(await db.user.count({ where: { email: { startsWith: 'created-' } } })).toBe(0);
  });
});
