// PrintSmart Arena — send-push (owner new-order Web Push notifications).
//
// Deploy (later, needs Shiv YES):
//   supabase functions deploy send-push --no-verify-jwt
// Required secrets (generate once with: npx web-push generate-vapid-keys):
//   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:you@example.com
// The PUBLIC key must also be copied into PUSH_VAPID_PUBLIC_KEY in site/owner/app.js.
// SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY are provided by the platform.
//
// Auth: either the service-role bearer key, or a signed-in shop owner's JWT
// (the desktop CloudClient calls this with the owner session after ingesting a
// new cloud order). Best-effort by design: callers must ignore failures, and
// missing VAPID secrets return 503 {ok:false} instead of throwing.
import {
  constantTimeEqual,
  createServiceClient,
  errorResponse,
  handleCors,
  isUuid,
  jsonResponse,
} from '../_shared/cors.ts';

// @ts-ignore - npm specifier for Deno; web-push ships no bundled types we rely on.
import webpush from 'npm:web-push@3.6.7';

const MAX_SUBSCRIPTIONS = 50;

function vapidConfig() {
  return {
    publicKey: (Deno.env.get('VAPID_PUBLIC_KEY') || '').trim(),
    privateKey: (Deno.env.get('VAPID_PRIVATE_KEY') || '').trim(),
    subject: (Deno.env.get('VAPID_SUBJECT') || '').trim(),
  };
}

async function callerOwnsBranch(branchId: string, userId: string): Promise<boolean> {
  const supabase = createServiceClient();
  const { data: branch, error } = await supabase
    .from('branches')
    .select('shop_id')
    .eq('id', branchId)
    .maybeSingle();
  if (error || !branch) return false;
  const { data: shop } = await supabase
    .from('shops')
    .select('owner_user_id')
    .eq('id', branch.shop_id)
    .maybeSingle();
  return !!shop && shop.owner_user_id === userId;
}

async function authorize(req: Request, branchId: string): Promise<boolean> {
  const auth = req.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return false;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (serviceKey && constantTimeEqual(token, serviceKey)) return true;
  // Owner JWT: validate against Supabase Auth, then check shop ownership.
  try {
    const url = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
    const anon = Deno.env.get('SUPABASE_ANON_KEY') || '';
    if (!url || !anon) return false;
    const res = await fetch(url + '/auth/v1/user', {
      headers: { apikey: anon, Authorization: 'Bearer ' + token },
    });
    if (!res.ok) return false;
    const user = await res.json().catch(() => null);
    if (!user?.id) return false;
    return await callerOwnsBranch(branchId, String(user.id));
  } catch {
    return false;
  }
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== 'POST') return errorResponse('Method not allowed', 405);

  try {
    let body: Record<string, unknown> = {};
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return errorResponse('Invalid JSON body', 400);
    }
    const orderId = isUuid(body.orderId) ? String(body.orderId) : '';
    const branchIdIn = isUuid(body.branchId) ? String(body.branchId) : '';
    if (!orderId && !branchIdIn) return errorResponse('orderId or branchId required', 400);

    const supabase = createServiceClient();

    let branchId = branchIdIn;
    let order: { token_no?: number; total_price?: number; branch_id?: string } | null = null;
    if (orderId) {
      const { data, error } = await supabase
        .from('orders')
        .select('token_no,total_price,branch_id')
        .eq('id', orderId)
        .maybeSingle();
      if (error || !data) return errorResponse('Order not found', 404);
      order = data;
      branchId = String(data.branch_id || branchIdIn);
    }
    if (!branchId) return errorResponse('branchId could not be resolved', 400);

    if (!(await authorize(req, branchId))) {
      return errorResponse('Unauthorized', 401);
    }

    const vapid = vapidConfig();
    if (!vapid.publicKey || !vapid.privateKey || !vapid.subject) {
      return jsonResponse({ ok: false, error: 'Push not configured' }, 503);
    }

    const { data: subs, error: subsError } = await supabase
      .from('push_subscriptions')
      .select('id,endpoint,p256dh,auth')
      .eq('branch_id', branchId)
      .eq('role', 'owner')
      .limit(MAX_SUBSCRIPTIONS);
    if (subsError) {
      console.error('[send-push] subscription lookup failed:', subsError.message);
      return jsonResponse({ ok: true, sent: 0, skipped: 'lookup_failed' }, 200);
    }
    if (!subs || !subs.length) {
      return jsonResponse({ ok: true, sent: 0, skipped: 'no_subscriptions' }, 200);
    }

    const title = typeof body.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 80)
      : 'New print order';
    const defaultBody = order
      ? `Token #${order.token_no ?? ''} · ₹${Number(order.total_price) || 0}`
      : 'A new order arrived at your shop.';
    const text = typeof body.body === 'string' && body.body.trim()
      ? body.body.trim().slice(0, 240)
      : defaultBody;
    const payload = JSON.stringify({
      title,
      body: text,
      icon: '/owner/icon-192.png',
      url: '/owner/',
    });

    const wp = webpush as unknown as {
      setVapidDetails(subject: string, publicKey: string, privateKey: string): void;
      sendNotification(sub: unknown, payload: string): Promise<unknown>;
    };
    wp.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

    let sent = 0;
    let failed = 0;
    for (const sub of subs) {
      try {
        await wp.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload,
        );
        sent += 1;
      } catch (err) {
        failed += 1;
        const status = (err as { statusCode?: number })?.statusCode;
        if (status === 404 || status === 410) {
          // Subscription is gone for good — drop the stale row.
          await supabase.from('push_subscriptions').delete().eq('id', sub.id);
        }
      }
    }
    return jsonResponse({ ok: true, sent, failed }, 200);
  } catch (err) {
    console.error('[send-push] unhandled:', err);
    return errorResponse('Push send failed', 500, { ok: false });
  }
});
