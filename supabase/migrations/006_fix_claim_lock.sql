-- PrintSmart Arena 006: fix claim_order_lock (bug found live 21 Dec 2026).
--
-- Bug in 005: the branch
--   if v_order.status = 'Approved' and v_order.locked_by_device is distinct from v_device
-- fires even when locked_by_device IS NULL, because in Postgres
-- NULL IS DISTINCT FROM 'desktop-...' is TRUE. The desktop syncs status
-- 'Approved' to the cloud BEFORE claiming for print, so every cloud order
-- was permanently blocked ("approved on another device") on its first print.
--
-- Correct semantics: this RPC is a PRINT claim, not an approve claim.
--  - Any device whose lease is free/expired (or its own) may claim, whatever
--    the current status (Pending / Approved / PrintFailed) — approval on a
--    phone must never lock out the shop PC that actually prints.
--  - A fresh (< 90 s) lease held by a DIFFERENT device blocks — that is the
--    double-print race between two counters that this lock exists to stop.
--  - Finished orders (Printed / Done / Rejected) can no longer be claimed
--    (desktop reprints skip the claim entirely).
-- Idempotent: safe to re-run.

create or replace function public.claim_order_lock(p_order_id uuid, p_device_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_uid uuid;
  v_device text;
  v_order public.orders%rowtype;
  v_owner_uid uuid;
  v_now timestamptz := now();
begin
  v_role := coalesce(auth.role(), '');
  v_uid := auth.uid();

  if v_role <> 'service_role' and v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Authentication required');
  end if;

  v_device := nullif(btrim(left(coalesce(p_device_id, ''), 120)), '');
  if v_device is null then
    return jsonb_build_object('ok', false, 'error', 'Device ID is required');
  end if;

  select o.*
  into v_order
  from public.orders o
  where o.id = p_order_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Order not found');
  end if;

  if v_role <> 'service_role' then
    select s.owner_user_id
    into v_owner_uid
    from public.shops s
    where s.id = v_order.shop_id;

    if v_owner_uid is distinct from v_uid then
      return jsonb_build_object('ok', false, 'error', 'Forbidden');
    end if;
  end if;

  if v_order.status in ('Printed', 'Done', 'Rejected') then
    return jsonb_build_object(
      'ok', false,
      'error', 'Order can no longer be approved',
      'status', v_order.status
    );
  end if;

  if v_order.locked_by_device is not null
     and v_order.locked_by_device <> v_device
     and v_order.locked_at is not null
     and v_order.locked_at > v_now - interval '90 seconds' then
    return jsonb_build_object(
      'ok', false,
      'error', 'Already claimed by another device',
      'lockedBy', v_order.locked_by_device,
      'lockedAt', v_order.locked_at
    );
  end if;

  update public.orders
  set locked_by_device = v_device,
      locked_at = v_now
  where id = p_order_id;

  return jsonb_build_object(
    'ok', true,
    'lockedBy', v_device,
    'lockedAt', v_now
  );
end;
$$;

revoke all on function public.claim_order_lock(uuid, text) from public, anon;
grant execute on function public.claim_order_lock(uuid, text) to authenticated, service_role;
