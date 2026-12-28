import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';

test('fresh database, authentication, overlap constraint and booking approval', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  // This test requires an explicitly designated disposable PostgreSQL database.
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL!;
  process.env.SEED_DEMO_DATA = 'false';
  process.env.EQUIPHUB_NO_LISTEN = 'true';
  const { default: app } = await import('../server.ts');
  const { pool } = await import('../src/db/index.ts');
  const { signSessionToken } = await import('../src/lib/auth-crypto.ts');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = (server.address() as { port: number }).port;
  const base = `http://127.0.0.1:${port}`;
  const call = async (path: string, method = 'GET', body?: unknown, token?: string, cookie?: string) => {
    const response = await fetch(base + path, {
      method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
  };
  const id = randomUUID();
  try {
    assert.equal((await call('/api/health')).status, 200);
    assert.equal((await call('/api/auth/me')).status, 401);
    const email = `student-${id}@example.test`;
    const password = 'test-password-123';
    const registered = await call('/api/auth/register', 'POST', { email, password, fullName: 'Test Student', registrationNo: id, department: 'ICT', role: 'student' });
    assert.equal(registered.status, 201);
    assert.ok(registered.cookie);
    const login = await call('/api/auth/login', 'POST', { email, password });
    assert.equal(login.status, 200);
    assert.ok(login.cookie);
    assert.equal((await call('/api/auth/me', 'GET', undefined, undefined, login.cookie)).data.profile.email, email);
    const reset = await call('/api/auth/forgot-password', 'POST', { email, registrationNo: id });
    assert.equal(reset.data.resetToken, undefined);
    const admin = (await pool.query("INSERT INTO profiles(full_name,email,registration_no,department,role) VALUES ('Test Admin',$1,'ADM','ICT','admin') RETURNING id", [`admin-${id}@example.test`])).rows[0].id;
    const adminToken = signSessionToken(admin, `admin-${id}@example.test`);
    const category = (await pool.query('INSERT INTO categories(category_name) VALUES ($1) RETURNING id', [id])).rows[0].id;
    const equipment = (await pool.query("INSERT INTO equipment(category_id,equipment_name,asset_code,brand,model) VALUES ($1,'Test Asset',$2,'Test','Test') RETURNING id", [category,id])).rows[0].id;
    const start = new Date(Date.now() + 3600000);
    const end = new Date(start.getTime() + 3600000);
    const body = { equipmentId: equipment, startDatetime: start.toISOString(), endDatetime: end.toISOString(), purpose: 'Integration test' };
    const first = await call('/api/bookings','POST',body,undefined, login.cookie);
    const second = await call('/api/bookings','POST',body,undefined, login.cookie);
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.equal((await call(`/api/bookings/${first.data.booking.id}/decision`,'POST',{decision:'approved'},adminToken)).status, 200);
    assert.equal((await call(`/api/bookings/${second.data.booking.id}/decision`,'POST',{decision:'approved'},adminToken)).status, 409);
    await assert.rejects(pool.query("UPDATE bookings SET status='approved' WHERE id=$1",[second.data.booking.id]), { code: '23P01' });
    assert.equal((await call('/api/bookings','POST',{...body,startDatetime:end.toISOString(),endDatetime:new Date(end.getTime()+3600000).toISOString()},undefined, login.cookie)).status, 201);
    assert.equal((await call('/api/auth/logout','POST',undefined,undefined,login.cookie)).status, 200);
    assert.equal((await call('/api/auth/me','GET',undefined,undefined,login.cookie)).status, 401);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pool.end();
  }
});
