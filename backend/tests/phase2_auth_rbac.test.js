/**
 * Integration tests for Multi-Tenant Organization Auth, Invites, RBAC, and Audit Logs.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.NODE_ENV = 'test';
process.env.INTERNAL_API_KEY = process.env.INTERNAL_API_KEY || 'test_internal_key_12345';
process.env.PORT = '0';

const express = require('express');
const cookieParser = require('cookie-parser');
const authRoutes = require('../src/routes/authRoutes');
const orgRoutes = require('../src/routes/orgRoutes');
const { resetDevStoreForTests } = require('../src/config/dataStore');
const { notFoundHandler, globalErrorHandler } = require('../src/middleware/errorHandler');

function createTestServer() {
  const app = express();
  app.use(cookieParser());
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  app.use('/api/org', orgRoutes);
  app.use(notFoundHandler);
  app.use(globalErrorHandler);

  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function apiRequest(baseUrl, path, { method = 'GET', body, cookie } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const setCookie = res.headers.get('set-cookie');
  const cookiePair = setCookie ? setCookie.split(';')[0] : null;
  const json = await res.json();
  return { status: res.status, json, cookie: cookiePair, setCookieRaw: setCookie };
}

test('Multi-tenant Auth, Invitations, RBAC Enforcement, and Audit Logs', async () => {
  resetDevStoreForTests();
  const { server, baseUrl } = await createTestServer();

  try {
    // 1. Register Company A (TechNova)
    const regA = await apiRequest(baseUrl, '/api/auth/register-org', {
      method: 'POST',
      body: {
        companyName: 'TechNova',
        companyEmail: 'ops@technova.com',
        fullName: 'Rahul Admin',
        email: 'rahul.admin@technova.com',
        password: 'StrongPassword123!',
      },
    });
    assert.equal(regA.status, 201);
    assert.equal(regA.json.data.user.role, 'company_admin');
    assert.ok(regA.cookie && regA.cookie.startsWith('easymark_token='));
    assert.match(regA.setCookieRaw, /HttpOnly/i);
    const techNovaOrgId = regA.json.data.user.orgId;
    const adminCookie = regA.cookie;

    // 2. Register Company B (BetaCorp)
    const regB = await apiRequest(baseUrl, '/api/auth/register-org', {
      method: 'POST',
      body: {
        companyName: 'BetaCorp',
        companyEmail: 'admin@betacorp.io',
        fullName: 'Alice Beta',
        email: 'alice@betacorp.io',
        password: 'BetaPassword123!',
      },
    });
    assert.equal(regB.status, 201);
    assert.notEqual(regB.json.data.user.orgId, techNovaOrgId);
    const betaCookie = regB.cookie;

    // 3. Session check /api/auth/me returns TechNova admin
    const meRes = await apiRequest(baseUrl, '/api/auth/me', { cookie: adminCookie });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.json.data.authenticated, true);
    assert.equal(meRes.json.data.user.organization.name, 'TechNova');

    // 4. TechNova Admin invites employee Bob
    const inviteRes = await apiRequest(baseUrl, '/api/org/invites', {
      method: 'POST',
      cookie: adminCookie,
      body: { email: 'bob.dev@technova.com', role: 'employee' },
    });
    assert.equal(inviteRes.status, 201);
    const inviteToken = inviteRes.json.data.inviteToken;
    assert.ok(inviteToken);

    // 5. Bob accepts invite -> joins TechNova as employee
    const acceptRes = await apiRequest(baseUrl, '/api/auth/accept-invite', {
      method: 'POST',
      body: {
        token: inviteToken,
        fullName: 'Bob Developer',
        password: 'BobPassword123!',
      },
    });
    assert.equal(acceptRes.status, 201);
    assert.equal(acceptRes.json.data.user.orgId, techNovaOrgId);
    assert.equal(acceptRes.json.data.user.role, 'employee');
    const bobId = acceptRes.json.data.user.id;
    const bobCookie = acceptRes.cookie;

    // 6. RBAC: Employee Bob cannot invite users or view audit logs -> 403 Forbidden
    const deniedInvite = await apiRequest(baseUrl, '/api/org/invites', {
      method: 'POST',
      cookie: bobCookie,
      body: { email: 'someone@technova.com', role: 'employee' },
    });
    assert.equal(deniedInvite.status, 403);
    assert.equal(deniedInvite.json.error.code, 'FORBIDDEN');

    const deniedAudit = await apiRequest(baseUrl, '/api/org/audit-logs', {
      cookie: bobCookie,
    });
    assert.equal(deniedAudit.status, 403);

    // 7. Cross-Tenant Isolation: BetaCorp admin cannot modify TechNova user -> 404
    const crossTenantUpdate = await apiRequest(baseUrl, `/api/org/users/${bobId}`, {
      method: 'PATCH',
      cookie: betaCookie,
      body: { role: 'company_admin' },
    });
    assert.equal(crossTenantUpdate.status, 404);

    // 8. TechNova Admin lists members, updates Bob, and inspects Audit Logs (sees denied attempts)
    const usersRes = await apiRequest(baseUrl, '/api/org/users', { cookie: adminCookie });
    assert.equal(usersRes.status, 200);
    assert.equal(usersRes.json.data.members.length, 2);

    const patchBob = await apiRequest(baseUrl, `/api/org/users/${bobId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { permissions: ['docs.read', 'integrations.read', 'actions.send_email'] },
    });
    assert.equal(patchBob.status, 200);
    assert.deepEqual(patchBob.json.data.permissions, ['docs.read', 'integrations.read', 'actions.send_email']);

    const auditRes = await apiRequest(baseUrl, '/api/org/audit-logs', { cookie: adminCookie });
    assert.equal(auditRes.status, 200);
    assert.ok(auditRes.json.data.some((l) => l.status === 'denied'));
    assert.ok(auditRes.json.data.some((l) => l.actionType === 'org.registered'));

    // 9. Wrong password rejected + valid login works
    const badLogin = await apiRequest(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'bob.dev@technova.com', password: 'WrongPassword!' },
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await apiRequest(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'bob.dev@technova.com', password: 'BobPassword123!' },
    });
    assert.equal(goodLogin.status, 200);
    assert.equal(goodLogin.json.data.user.email, 'bob.dev@technova.com');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
