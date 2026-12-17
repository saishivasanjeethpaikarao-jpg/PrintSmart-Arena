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

Deno.serve(async (req: Request) => {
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
    const supabase = createServiceClient();

    const { data: order, error: lookupErr } = await supabase
      .from('orders')
      .select('id, status, order_token_hash')
      .eq('id', orderId)
      .maybeSingle();

    if (lookupErr) {
      console.error('[confirm-order] lookup failed:', lookupErr);
      return errorResponse('Could not verify order', 500);
    }
    if (!order || !constantTimeEqual(String(order.order_token_hash || ''), tokenHash)) {
      return errorResponse('Order not found', 404);
    }

    if (order.status === 'Uploading') {
      const { error: updateErr } = await supabase
        .from('orders')
        .update({ status: 'Pending' })
        .eq('id', orderId)
        .eq('status', 'Uploading');

      if (updateErr) {
        console.error('[confirm-order] status update failed:', updateErr);
        return errorResponse('Could not confirm order', 500);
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
});
