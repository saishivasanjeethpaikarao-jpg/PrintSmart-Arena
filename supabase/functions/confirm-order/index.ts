import {
  constantTimeEqual,
  createServiceClient,
  errorResponse,
  handleCors,
  isUuid,
  jsonResponse,
  readJsonBody,
  sha256Hex,
} from '../_shared/cors.ts';

export const PUSH_TIMEOUT_MS = 3500;

export interface NotifyOrderPushOptions {
  fetch?: typeof fetch;
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
}

export interface ConfirmOrderDeps {
  supabase?: ReturnType<typeof createServiceClient>;
  notifyOrderPush?: (orderId: string, branchId: string) => Promise<unknown>;
  fetch?: typeof fetch;
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
}

function readEnv(key: string, env?: Record<string, string | undefined>): string {
  if (env && Object.prototype.hasOwnProperty.call(env, key)) {
    return String(env[key] ?? '').trim();
  }
  if (typeof Deno !== 'undefined' && Deno.env && typeof Deno.env.get === 'function') {
    return String(Deno.env.get(key) ?? '').trim();
  }
  const procEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  return String(procEnv?.[key] ?? '').trim();
}

export async function notifyOrderPush(
  orderId: string,
  branchId: string,
  opts: NotifyOrderPushOptions = {},
): Promise<{ ok: boolean; status?: number; skipped?: string; error?: string }> {
  const supabaseUrl = readEnv('SUPABASE_URL', opts.env).replace(/\/+$/, '');
  const serviceKey = readEnv('SUPABASE_SERVICE_ROLE_KEY', opts.env);
  const anonKey = readEnv('SUPABASE_ANON_KEY', opts.env);

  if (!supabaseUrl || !serviceKey) {
    return { ok: false, skipped: 'missing_env' };
  }

  const fetchImpl = opts.fetch || globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return { ok: false, skipped: 'missing_fetch' };
  }

  const timeoutMs = Math.max(100, Number(opts.timeoutMs) || PUSH_TIMEOUT_MS);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchImpl(`${supabaseUrl}/functions/v1/send-push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${serviceKey}`,
        apikey: anonKey || serviceKey,
      },
      body: JSON.stringify({ orderId, branchId }),
      signal: controller.signal,
    });
    return { ok: res.ok, status: res.status };
  } catch (err) {
    console.error('[confirm-order] notifyOrderPush failed:', err);
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    clearTimeout(timer);
  }
}

export async function handleConfirmOrder(
  req: Request,
  deps: ConfirmOrderDeps = {},
): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.data;

    const orderId = String(body.orderId || '').trim();
    const token = String(body.token || '').trim();
    if (!isUuid(orderId) || !token) {
      return errorResponse('Valid orderId and token are required', 400);
    }

    const tokenHash = await sha256Hex(token);
    const supabase = deps.supabase || createServiceClient();

    const { data: order, error: lookupErr } = await supabase
      .from('orders')
      .select('id, status, order_token_hash, branch_id')
      .eq('id', orderId)
      .maybeSingle();

    if (lookupErr) {
      console.error('[confirm-order] lookup failed:', lookupErr);
      return errorResponse('Could not verify order', 500);
    }
    if (!order || !constantTimeEqual(String(order.order_token_hash || ''), tokenHash)) {
      return errorResponse('Order not found', 404);
    }

    // Atomic conditional transition: only the single call that transitions
    // Uploading -> Pending receives a row back and triggers owner Web Push.
    const { data: transitioned, error: updateErr } = await supabase
      .from('orders')
      .update({ status: 'Pending' })
      .eq('id', orderId)
      .eq('status', 'Uploading')
      .select('id, branch_id, token_no, total_price')
      .maybeSingle();

    if (updateErr) {
      console.error('[confirm-order] status update failed:', updateErr);
      return errorResponse('Could not confirm order', 500);
    }

    if (transitioned) {
      const pushBranchId = String(transitioned.branch_id || order.branch_id || '');
      try {
        if (typeof deps.notifyOrderPush === 'function') {
          await deps.notifyOrderPush(orderId, pushBranchId);
        } else {
          await notifyOrderPush(orderId, pushBranchId, {
            fetch: deps.fetch,
            env: deps.env,
            timeoutMs: deps.timeoutMs,
          });
        }
      } catch (pushErr) {
        console.error('[confirm-order] push notification error ignored:', pushErr);
      }
    }

    const { data: customerOrder, error: billErr } = await supabase.rpc('get_customer_order', {
      p_order_id: orderId,
      p_token_hash: tokenHash,
    });
    if (billErr || !customerOrder) {
      console.error('[confirm-order] get_customer_order failed:', billErr);
      return errorResponse('Could not load confirmed order', 500);
    }

    return jsonResponse(customerOrder, 200);
  } catch (err) {
    console.error('[confirm-order] unhandled:', err);
    return errorResponse('Something went wrong. Please try again.', 500);
  }
}

if (typeof Deno !== 'undefined' && typeof Deno.serve === 'function' && import.meta.main) {
  Deno.serve((req: Request) => handleConfirmOrder(req));
}
