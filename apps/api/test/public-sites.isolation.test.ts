import type { INestApplication } from '@nestjs/common';
import { PublicBrandingView } from '@vachelearn/contracts';
import request from 'supertest';
import type { PrismaClient } from '../generated/prisma/client';
import { createTestApp } from './app';
import { resetDatabase, testPrisma } from './db';

/*
 * Public site branding (D-152): the colour of a tenant's public pages, without a session. Only an active tenant with
 * its public catalog on answers, with nothing but the colour; every other case is the same 404.
 */

let app: INestApplication;
let db: PrismaClient;

beforeAll(async () => {
  ({ app } = await createTestApp());
  db = testPrisma();
});
beforeEach(async () => {
  await resetDatabase(db);
});
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

async function tenant(
  slug: string,
  opts: { public?: boolean; color?: string | null; status?: 'active' | 'suspended' | 'archived' },
) {
  const t = await db.tenant.create({
    data: {
      slug,
      displayName: `${slug} (Demo)`,
      defaultTimezone: 'Asia/Kolkata',
      status: opts.status ?? 'active',
      ...(opts.status === 'suspended' ? { suspendedAt: new Date(), suspendedReason: 'Test' } : {}),
      ...(opts.status === 'archived' ? { archivedAt: new Date(), archivedReason: 'Test' } : {}),
      settings: { create: { publicCatalogEnabled: opts.public ?? false } },
    },
  });
  if (opts.color !== undefined) {
    await db.tenantBranding.create({ data: { tenantId: t.id, primaryColor: opts.color } });
  }
  return t.id;
}

const get = (slug: string) =>
  request(app.getHttpServer()).get(`/api/v1/public/sites/${encodeURIComponent(slug)}/branding`);

describe('GET /public/sites/{slug}/branding (D-152)', () => {
  it('returns only the colour of an active public tenant, without a session', async () => {
    const id = await tenant('site-a', { public: true, color: '#214f44' });
    await tenant('site-b', { public: true, color: '#2563eb' });
    const res = await get('site-a');
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(PublicBrandingView.parse(res.body)).toEqual({ primaryColor: '#214f44' });
    expect(Object.keys(res.body as object)).toEqual(['primaryColor']);
    expect(JSON.stringify(res.body)).not.toContain(id);
    expect(res.headers['cache-control']).toBe('public, max-age=60');
  });

  it('answers null when the public tenant has no colour (VacheLearn’s own)', async () => {
    await tenant('site-plain', { public: true });
    const res = await get('site-plain');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ primaryColor: null });
  });

  it.each([
    ['public catalog off', 'site-private', { public: false, color: '#214f44' }],
    ['suspended', 'site-suspended', { public: true, color: '#214f44', status: 'suspended' }],
    ['archived', 'site-archived', { public: true, color: '#214f44', status: 'archived' }],
  ] as const)('is the same 404 when the tenant is %s', async (_case, slug, opts) => {
    await tenant(slug, opts);
    const res = await get(slug);
    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toContain('#214f44');
  });

  it.each(['no-such-tenant', 'SITE-A', 'a', '..%2fsite-a', "site-a' or 1=1"])(
    'is a 404 for an unknown or malformed slug (%s)',
    async (slug) => {
      await tenant('site-a', { public: true, color: '#214f44' });
      const res = await get(slug);
      expect(res.status).toBe(404);
    },
  );
});
