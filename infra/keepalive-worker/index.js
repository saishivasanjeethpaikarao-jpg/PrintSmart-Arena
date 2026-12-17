// PrintSmart Arena — Free Cloudflare Cron Worker
// Pings Supabase Edge Function `ping` every 2 days (06:00 UTC) to prevent 7-day free-tier pause,
// and optionally triggers `sweep-files` if SWEEP_URL + SWEEP_SECRET are configured.

async function runKeepalive(env) {
  const pingUrl = String(env.PING_URL || '').trim();
  if (!pingUrl) {
    throw new Error('Missing PING_URL secret');
  }

  const pingRes = await fetch(pingUrl, {
    method: 'GET',
    headers: { 'User-Agent': 'printsmart-arena-keepalive/1.0' },
  });
  const pingText = await pingRes.text();
  if (!pingRes.ok) {
    throw new Error(`PING_URL failed (${pingRes.status}): ${pingText.slice(0, 200)}`);
  }

  const result = {
    ok: true,
    pingStatus: pingRes.status,
    pingBody: pingText.slice(0, 200),
    sweepStatus: null,
  };

  const sweepUrl = String(env.SWEEP_URL || '').trim();
  const sweepSecret = String(env.SWEEP_SECRET || '').trim();
  if (sweepUrl && sweepSecret) {
    const sweepRes = await fetch(sweepUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-sweep-secret': sweepSecret,
      },
      body: '{}',
    });
    const sweepText = await sweepRes.text();
    result.sweepStatus = sweepRes.status;
    if (!sweepRes.ok) {
      throw new Error(`SWEEP_URL failed (${sweepRes.status}): ${sweepText.slice(0, 200)}`);
    }
  }

  return result;
}

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      runKeepalive(env).then((res) => {
        console.log('[keepalive] ok:', JSON.stringify(res));
      }),
    );
  },

  async fetch(request, env) {
    if (request.method !== 'GET') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(
      JSON.stringify({
        ok: true,
        worker: 'printsmart-arena-keepalive',
        configured: {
          ping: Boolean(String(env.PING_URL || '').trim()),
          sweep: Boolean(String(env.SWEEP_URL || '').trim() && String(env.SWEEP_SECRET || '').trim()),
        },
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  },
};
