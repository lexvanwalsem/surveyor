import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FORGE_URL, sendToForge } from '../forge.mjs';

test('sendToForge posts exported JSON to /api/load and returns serviceName on success', async () => {
  let seen = null;
  const res = await sendToForge(
    { schemaVersion: 1, endpoints: {} },
    {
      fetchImpl: async (url, init) => {
        seen = { url, method: init.method, body: JSON.parse(init.body) };
        return new Response(JSON.stringify({ serviceName: 'helpdesk' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      },
    },
  );
  assert.equal(res.ok, true);
  assert.equal(res.serviceName, 'helpdesk');
  assert.equal(seen.url, `${DEFAULT_FORGE_URL}/api/load`);
  assert.equal(seen.method, 'POST');
  assert.equal(seen.body.schemaVersion, 1);
});

test('sendToForge returns a clear error when Forge Studio is not running', async () => {
  const res = await sendToForge(
    { schemaVersion: 1, endpoints: {} },
    {
      url: 'http://127.0.0.1:4999/',
      fetchImpl: async () => { throw new TypeError('fetch failed'); },
    },
  );
  assert.equal(res.ok, false);
  assert.match(res.error, /not running on http:\/\/127\.0\.0\.1:4999/);
  assert.match(res.error, /surveyor-forge/);
});

test('sendToForge surfaces server validation errors', async () => {
  const res = await sendToForge(
    { bad: true },
    {
      fetchImpl: async () => new Response(JSON.stringify({ error: 'Invalid recording' }), { status: 400 }),
    },
  );
  assert.equal(res.ok, false);
  assert.match(res.error, /Invalid recording/);
});
