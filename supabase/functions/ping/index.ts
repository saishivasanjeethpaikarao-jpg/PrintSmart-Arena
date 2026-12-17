import {
  createServiceClient,
  errorResponse,
  handleCors,
  jsonResponse,
} from '../_shared/cors.ts';

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== 'GET' && req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const supabase = createServiceClient();
    const { count, error } = await supabase
      .from('trial_machines')
      .select('machine_hash', { count: 'exact', head: true });

    if (error) {
      console.error('[ping] database check failed:', error);
      return errorResponse('Database ping failed', 500, { ok: false });
    }

    return jsonResponse(
      {
        ok: true,
        ts: new Date().toISOString(),
        machines: count ?? 0,
      },
      200,
    );
  } catch (err) {
    console.error('[ping] unhandled:', err);
    return errorResponse('Ping failed', 500, { ok: false });
  }
});
