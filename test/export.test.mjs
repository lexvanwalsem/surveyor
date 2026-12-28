import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeHeaders } from '../headers.mjs';
import { addEntry, createStore, exportStore } from '../recorder.mjs';

test('summarizeHeaders keeps secrets and custom headers out by default', async () => {
  const result = await summarizeHeaders({
    req: {
      Authorization: 'Bearer secret-jwt-token',
      Cookie: 'sid=supersecret; theme=dark',
      'X-Api-Key': 'key-12345678',
      'X-Tenant-Id': 'acme-nl',
      Accept: 'application/json',
    },
    res: {
      'Content-Type': 'application/json',
      'Set-Cookie': 'sid=rotated-secret; HttpOnly; Path=/',
    },
  });

  assert.equal(result.req.custom, undefined);
  assert.equal(result.localSession, undefined);
  assert.equal(result.req.safe.accept, 'application/json');
  assert.ok(!JSON.stringify(result).includes('supersecret'));
  assert.ok(!JSON.stringify(result).includes('secret-jwt-token'));
  assert.ok(!JSON.stringify(result).includes('key-12345678'));
  assert.ok(!JSON.stringify(result).includes('acme-nl'));
});

test('summarizeHeaders captures custom headers and localSession only when opted in', async () => {
  const result = await summarizeHeaders(
    {
      req: {
        Authorization: 'Bearer secret-jwt-token',
        Cookie: 'sid=supersecret; csrftoken=csrf-123456',
        'X-Api-Key': 'key-12345678',
        'X-Tenant-Id': 'acme-nl',
        'X-Odoo-Db': 'prod',
      },
      res: {
        'Content-Type': 'application/json',
        'Set-Cookie': 'sid=rotated-secret; HttpOnly; Path=/',
      },
    },
    { captureCustomHeaders: true, captureLocalSession: true },
  );

  assert.deepEqual(result.req.custom, { 'x-tenant-id': 'acme-nl', 'x-odoo-db': 'prod' });
  assert.equal(result.req.custom['x-api-key'], undefined);
  assert.equal(result.req.custom.authorization, undefined);
  assert.equal(result.localSession.authorization, 'Bearer secret-jwt-token');
  assert.deepEqual(result.localSession.cookies, { sid: 'supersecret', csrftoken: 'csrf-123456' });
  assert.deepEqual(result.localSession.tokenHeaders, { 'x-api-key': 'key-12345678' });
  assert.deepEqual(result.localSession.setCookies, { sid: 'rotated-secret' });
  // Ensure raw secrets never leak into safe/names/tokensIn/tokensOut
  assert.ok(!JSON.stringify({ req: result.req, res: result.res, tokensIn: result.tokensIn, tokensOut: result.tokensOut }).includes('supersecret'));
  assert.ok(!JSON.stringify({ req: result.req, res: result.res, tokensIn: result.tokensIn, tokensOut: result.tokensOut }).includes('secret-jwt-token'));
});

test('queryExamples are captured only when keepExamples is enabled', () => {
  const withoutExamples = createStore();
  addEntry(
    withoutExamples,
    {
      method: 'GET',
      url: 'https://api.example/tickets?page=1&status=open',
      status: 200,
      timeMs: 42,
      type: 'Fetch',
      size: 100,
      resText: '{"items":[]}',
      resMime: 'application/json',
    },
    { keepExamples: false },
  );
  const epNo = Object.values(withoutExamples.endpoints)[0];
  assert.equal(epNo.queryExamples, undefined);

  const withExamples = createStore();
  for (const page of ['1', '2', '3', '4', '2']) {
    addEntry(
      withExamples,
      {
        method: 'GET',
        url: `https://api.example/tickets?page=${page}&status=open`,
        status: 200,
        timeMs: 42,
        type: 'Fetch',
        size: 100,
        resText: '{"items":[]}',
        resMime: 'application/json',
      },
      { keepExamples: true },
    );
  }
  const epYes = Object.values(withExamples.endpoints)[0];
  assert.deepEqual(epYes.queryExamples, { page: ['1', '2', '3'], status: ['open'] });
});

test('exportStore returns schemaVersion 1, omits valueIndex, filters calls and chains, and gates localSession', async () => {
  const store = createStore();
  const h1 = await summarizeHeaders(
    {
      req: { 'X-Tenant-Id': 'acme' },
      res: { 'Content-Type': 'application/json', 'Set-Cookie': 'sid=abc1234567; Path=/' },
    },
    { captureCustomHeaders: true, captureLocalSession: true },
  );
  addEntry(
    store,
    {
      method: 'POST',
      url: 'https://api.example/login',
      status: 200,
      timeMs: 80,
      type: 'Fetch',
      size: 120,
      reqText: '{"email":"a@b.c","password":"pw"}',
      reqMime: 'application/json',
      resText: '{"ticketId":"tck-998877"}',
      resMime: 'application/json',
      headers: h1,
    },
    { keepExamples: true },
  );

  const h2 = await summarizeHeaders(
    {
      req: { Cookie: 'sid=abc1234567', 'X-Tenant-Id': 'acme' },
      res: { 'Content-Type': 'application/json' },
    },
    { captureCustomHeaders: true, captureLocalSession: true },
  );
  addEntry(
    store,
    {
      method: 'GET',
      url: 'https://api.example/tickets/tck-998877',
      status: 200,
      timeMs: 30,
      type: 'Fetch',
      size: 90,
      resText: '{"id":"tck-998877"}',
      resMime: 'application/json',
      headers: h2,
    },
    { keepExamples: true },
  );

  addEntry(
    store,
    {
      method: 'GET',
      url: 'https://other.example/health',
      status: 200,
      timeMs: 10,
      type: 'Fetch',
      size: 20,
      resText: '{"ok":true}',
      resMime: 'application/json',
    },
    { keepExamples: true },
  );

  const loginKey = 'POST api.example/login';
  const ticketKey = 'GET api.example/tickets/tck-998877';

  // Full export without localSession
  const fullSafe = exportStore(store);
  assert.equal(fullSafe.schemaVersion, 1);
  assert.equal(fullSafe.surveyorVersion, '0.18.0');
  assert.equal(fullSafe.valueIndex, undefined);
  assert.equal(fullSafe.localSession, undefined);
  assert.equal(Object.keys(fullSafe.endpoints).length, 3);
  assert.equal(fullSafe.calls.length, 3);
  assert.ok(Object.keys(fullSafe.chains).length >= 1);
  assert.deepEqual(fullSafe.endpoints[loginKey].customHeaders, { 'x-tenant-id': { acme: 1 } });

  // Filtered export keeping only login endpoint drops cross-endpoint chains and other hosts
  const filtered = exportStore(store, { only: [loginKey], includeLocalSession: true });
  assert.deepEqual(Object.keys(filtered.endpoints), [loginKey]);
  assert.equal(filtered.calls.length, 1);
  assert.equal(filtered.calls[0].key, loginKey);
  assert.equal(Object.keys(filtered.chains).length, 0);
  assert.deepEqual(Object.keys(filtered.localSession), ['api.example']);
  assert.equal(filtered.localSession['api.example'].cookies.sid, 'abc1234567');

  // Filtered export keeping both linked endpoints preserves their chain
  const pair = exportStore(store, { only: [loginKey, ticketKey] });
  assert.equal(Object.keys(pair.endpoints).length, 2);
  assert.equal(pair.calls.length, 2);
  assert.ok(Object.keys(pair.chains).length >= 1);
  assert.equal(pair.localSession, undefined);
});
