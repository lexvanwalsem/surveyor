// Pure helper for sending a Surveyor JSON export to a local Surveyor Forge Studio instance.
// Only invoked on explicit user click; never sends anything automatically.

export const DEFAULT_FORGE_URL = 'http://127.0.0.1:4177';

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
      error: `Forge Studio is not running on ${base}. Start it with surveyor-forge or start-studio.cmd.`,
    };
  }
}
