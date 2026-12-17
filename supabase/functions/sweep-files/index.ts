import {
  constantTimeEqual,
  createServiceClient,
  errorResponse,
  handleCors,
  jsonResponse,
} from '../_shared/cors.ts';

interface ExpiredItemRow {
  order_id: string;
  item_id: string;
  storage_path: string;
  is_stale_pending: boolean;
}

function isAuthorized(req: Request): boolean {
  const authHeader = req.headers.get('authorization') || '';
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const sweepSecret = Deno.env.get('SWEEP_SECRET') || '';
  const providedSecret = (req.headers.get('x-sweep-secret') || '').trim();

  if (serviceKey && bearer && constantTimeEqual(bearer, serviceKey)) {
    return true;
  }
  if (sweepSecret && providedSecret && constantTimeEqual(providedSecret, sweepSecret)) {
    return true;
  }
  return false;
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== 'POST' && req.method !== 'GET') {
    return errorResponse('Method not allowed', 405);
  }

  if (!isAuthorized(req)) {
    return errorResponse('Unauthorized', 401);
  }

  try {
    const supabase = createServiceClient();
    const { data: rows, error: listErr } = await supabase.rpc('get_expired_storage_paths');
    if (listErr) {
      console.error('[sweep-files] get_expired_storage_paths failed:', listErr);
      return errorResponse('Could not query expired files', 500);
    }

    const expired = (rows || []) as ExpiredItemRow[];
    if (expired.length === 0) {
      return jsonResponse({ ok: true, deletedFiles: 0, updatedItems: 0, updatedOrders: 0 }, 200);
    }

    // Delete in batches of 100 from Storage
    const BATCH = 100;
    let deletedFiles = 0;
    const processedItemIds: string[] = [];
    const affectedOrders = new Map<string, boolean>(); // order_id -> is_stale_pending

    for (let i = 0; i < expired.length; i += BATCH) {
      const slice = expired.slice(i, i + BATCH);
      const paths = slice.map((r) => r.storage_path);
      const { data: removed, error: removeErr } = await supabase.storage
        .from('print-files')
        .remove(paths);

      if (removeErr) {
        console.error('[sweep-files] storage.remove failed:', removeErr);
        continue;
      }

      deletedFiles += Array.isArray(removed) ? removed.length : 0;
      for (const row of slice) {
        processedItemIds.push(row.item_id);
        affectedOrders.set(
          row.order_id,
          Boolean(affectedOrders.get(row.order_id) || row.is_stale_pending),
        );
      }
    }

    let updatedItems = 0;
    for (let i = 0; i < processedItemIds.length; i += BATCH) {
      const ids = processedItemIds.slice(i, i + BATCH);
      const { error: itemErr } = await supabase
        .from('order_items')
        .update({ file_deleted: true })
        .in('id', ids);
      if (itemErr) {
        console.error('[sweep-files] update order_items failed:', itemErr);
      } else {
        updatedItems += ids.length;
      }
    }

    let updatedOrders = 0;
    const nowIso = new Date().toISOString();
    for (const [orderId, isStalePending] of affectedOrders.entries()) {
      const { count, error: countErr } = await supabase
        .from('order_items')
        .select('id', { count: 'exact', head: true })
        .eq('order_id', orderId)
        .eq('file_deleted', false);

      if (countErr || (count ?? 0) > 0) continue;

      if (isStalePending) {
        const { error: ordErr } = await supabase
          .from('orders')
          .update({
            file_deleted: true,
            status: 'Rejected',
            rejected_reason: 'expired',
            finished_at: nowIso,
          })
          .eq('id', orderId)
          .in('status', ['Uploading', 'Pending']);
        if (!ordErr) updatedOrders += 1;
      } else {
        const { error: ordErr } = await supabase
          .from('orders')
          .update({ file_deleted: true })
          .eq('id', orderId);
        if (!ordErr) updatedOrders += 1;
      }
    }

    return jsonResponse(
      { ok: true, deletedFiles, updatedItems, updatedOrders },
      200,
    );
  } catch (err) {
    console.error('[sweep-files] unhandled:', err);
    return errorResponse('Sweep failed', 500);
  }
});
