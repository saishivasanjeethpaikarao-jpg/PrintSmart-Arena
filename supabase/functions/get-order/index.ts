import {
  createServiceClient,
  errorResponse,
  handleCors,
  isUuid,
  jsonResponse,
  sha256Hex,
} from '../_shared/cors.ts';

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== 'GET') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const url = new URL(req.url);
    const branchId = (url.searchParams.get('branchId') || '').trim();
    const orderId = (url.searchParams.get('orderId') || '').trim();
    const token = (url.searchParams.get('token') || '').trim();

    const supabase = createServiceClient();

    // Public shop/branch metadata lookup when branchId is queried without orderId
    if (branchId && !orderId) {
      if (!isUuid(branchId)) {
        return errorResponse('Valid branchId is required', 400);
      }
      const { data: branch, error: branchErr } = await supabase.rpc('get_public_branch', {
        p_branch_id: branchId,
      });
      if (branchErr) {
        console.error('[get-order] get_public_branch failed:', branchErr);
        return errorResponse('Could not load shop details', 500);
      }
      if (!branch) {
        return errorResponse('Shop branch not found', 404);
      }
      return jsonResponse(branch, 200);
    }

    if (!isUuid(orderId) || !token) {
      return errorResponse('Valid orderId and token are required', 400);
    }

    const tokenHash = await sha256Hex(token);
    const { data: order, error } = await supabase.rpc('get_customer_order', {
      p_order_id: orderId,
      p_token_hash: tokenHash,
    });

    if (error) {
      console.error('[get-order] get_customer_order failed:', error);
      return errorResponse('Could not load order', 500);
    }
    if (!order) {
      return errorResponse('Order not found', 404);
    }

    return jsonResponse(order, 200);
  } catch (err) {
    console.error('[get-order] unhandled:', err);
    return errorResponse('Something went wrong. Please try again.', 500);
  }
});
