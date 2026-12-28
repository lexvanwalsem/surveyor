// Pure helper for sending a Surveyor JSON export to a local Surveyor Forge Studio instance.
// Only invoked on explicit user click; never sends anything automatically.

export const DEFAULT_FORGE_URL = 'http://127.0.0.1:4177';
export const FORGE_PROTOCOL_URL = 'surveyor-forge://start?no-open';

/** Check whether a local Forge Studio instance responds on /api/health. */
export async function checkForgeRunning({ url = DEFAULT_FORGE_URL, timeoutMs = 800, fetchImpl = globalThis.fetch } = {}) {
  const base = String(url || DEFAULT_FORGE_URL).replace(/\/+$/, '');
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl(`${base}/api/health`, controller ? { signal: controller.signal } : undefined);
    return Boolean(res && res.ok);
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Poll Forge Studio until it comes online or `timeoutMs` elapses. */
export async function waitForForge({
  url = DEFAULT_FORGE_URL,
  timeoutMs = 6000,
  intervalMs = 250,
  fetchImpl = globalThis.fetch,
} = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() <= deadline) {
    if (await checkForgeRunning({ url, timeoutMs: Math.min(800, intervalMs * 2), fetchImpl })) return true;
    if (Date.now() + intervalMs > deadline) break;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return false;
}

/**
 * POST an exported Surveyor store JSON to a local Surveyor Forge Studio `/api/load` endpoint.
 * -> { ok: true, url, serviceName } | { ok: false, url, error }
 */
export async function sendToForge(exported, { url = DEFAULT_FORGE_URL, fetchImpl = globalThis.fetch } = {}) {
  const base = String(url || DEFAULT_FORGE_URL).replace(/\/+$/, '');
  try {
    const res = await fetchImpl(`${base}/api/load`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(exported),
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const body = await res.json();
        if (body && typeof body.error === 'string') detail = body.error;
      } catch { /* keep HTTP status */ }
      return { ok: false, url: base, error: `Forge Studio rejected the export: ${detail}` };
    }
    const data = await res.json();
    return { ok: true, url: base, serviceName: data?.serviceName ?? '' };
  } catch {
    return {
      ok: false,
      url: base,
      error: `Could not reach Forge Studio on ${base}. Start it via the Surveyor Forge icon, surveyor-forge, or run install-windows-app.ps1.`,
    };
  }
}
