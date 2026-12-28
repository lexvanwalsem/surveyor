import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FORGE_URL, FORGE_PROTOCOL_URL, checkForgeRunning, sendToForge, waitForForge } from '../forge.mjs';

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
  assert.equal(FORGE_PROTOCOL_URL, 'surveyor-forge://start?no-open');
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
  assert.match(res.error, /Could not reach Forge Studio on http:\/\/127\.0\.0\.1:4999/);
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

test('checkForgeRunning and waitForForge detect startup after retries and timeout cleanly', async () => {
  let calls = 0;
  const up = await checkForgeRunning({
    fetchImpl: async () => new Response('{"ok":true}', { status: 200 }),
  });
  assert.equal(up, true);

  const online = await waitForForge({
    timeoutMs: 400,
    intervalMs: 25,
    fetchImpl: async () => {
      calls++;
      if (calls < 3) throw new TypeError('not ready');
      return new Response('{"ok":true}', { status: 200 });
    },
  });
  assert.equal(online, true);
  assert.equal(calls, 3);

  const timedOut = await waitForForge({
    timeoutMs: 80,
    intervalMs: 20,
    fetchImpl: async () => { throw new TypeError('offline'); },
  });
  assert.equal(timedOut, false);
});
