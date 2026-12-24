-- Migration 007: Multi-counter smart dispatch + counter/printer labels + needs_review support
-- Ready for owner-approved apply via Supabase Management API / CLI.
-- Idempotent migration safe for re-runs.

-- 1. Counter heartbeats table (cached live state for multi-PC smart routing)
create table if not exists public.counter_heartbeats (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  counter_id text not null,
  counter_name text not null default 'Counter 1',
  bw_printer_name text not null default '',
  colour_printer_name text not null default '',
  bw_ready boolean not null default true,
  colour_ready boolean not null default false,
  queue_length integer not null default 0,
  last_seen_at timestamptz not null default now(),
  unique (branch_id, counter_id)
);

create index if not exists idx_counter_heartbeats_branch_seen
  on public.counter_heartbeats(branch_id, last_seen_at desc);

alter table public.counter_heartbeats enable row level security;

revoke all on public.counter_heartbeats from anon;
grant select, insert, update, delete on public.counter_heartbeats to authenticated, service_role;

drop policy if exists "Owners manage own branch counters" on public.counter_heartbeats;
create policy "Owners manage own branch counters"
  on public.counter_heartbeats
  for all
  to authenticated
  using (
    exists (
      select 1 from public.shops s
      where s.id = counter_heartbeats.shop_id
        and s.owner_user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.shops s
      where s.id = counter_heartbeats.shop_id
        and s.owner_user_id = auth.uid()
    )
  );

-- 2. Assignment columns on orders and order_items
alter table public.orders
  add column if not exists assigned_counter_id text not null default '',
  add column if not exists assigned_counter_name text not null default '',
  add column if not exists assigned_printer_label text not null default '';

alter table public.order_items
  add column if not exists assigned_counter_id text not null default '',
  add column if not exists assigned_counter_name text not null default '',
  add column if not exists assigned_printer_label text not null default '';

-- 3. Allow 'needs_review' status on orders (mid-print claim holder death / manual staff review)
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('Uploading','Pending','Approved','PrintFailed','Printed','Rejected','Done','needs_review'));

-- 4. Update get_expired_storage_paths() so 'needs_review' (alongside 'Approved' and 'PrintFailed')
--    is NEVER auto-swept.
create or replace function public.get_expired_storage_paths()
returns table(order_id uuid, item_id uuid, storage_path text, is_stale_pending boolean)
language sql
stable
security definer
set search_path = public
as $$
  select
    o.id as order_id,
    oi.id as item_id,
    oi.storage_path,
    (o.status in ('Uploading', 'Pending')) as is_stale_pending
  from public.orders o
  join public.order_items oi on oi.order_id = o.id
  where oi.file_deleted = false
    and oi.storage_path <> ''
    and o.status not in ('Approved', 'PrintFailed', 'needs_review')
    and (
      (
        o.status in ('Printed', 'Rejected', 'Done')
        and coalesce(o.finished_at, o.printed_at, o.updated_at) < now() - interval '1 hour'
      )
      or
      (
        o.status in ('Uploading', 'Pending')
        and o.created_at < now() - interval '24 hours'
      )
    );
$$;

revoke all on function public.get_expired_storage_paths() from public, anon, authenticated;
grant execute on function public.get_expired_storage_paths() to service_role;

-- 5. Update claim_order_lock(p_order_id, p_device_id) so 'needs_review' is also blocked
--    from silent re-claiming until staff explicitly reviews the job.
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

  if v_order.status in ('Printed', 'Done', 'Rejected', 'needs_review') then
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

-- 6. Replace get_customer_order to read counter_heartbeats & assigned_counter_* fields
create or replace function public.get_customer_order(p_order_id uuid, p_token_hash text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', o.id,
    'orderId', o.id,
    'branchId', o.branch_id,
    'tokenNo', o.token_no,
    'tokenDate', o.token_date,
    'status', o.status,
    'price', o.total_price,
    'totalPrice', o.total_price,
    'finishing', coalesce(o.finishing, '[]'::jsonb),
    'finishingPrice', coalesce(o.finishing_price, 0),
    'lockedByDevice', o.locked_by_device,
    'refundAmount', coalesce(o.refund_amount, 0),
    'reprintTotal', coalesce(o.reprint_total, 0),
    'fileCount', o.file_count,
    'file', o.file_summary,
    'fileDeleted', o.file_deleted,
    'rejectedReason', o.rejected_reason,
    'shopName', s.name,
    'branchName', b.name,
    'counterLabel', coalesce(nullif(b.counter_label, ''), 'Main Counter'),
    'assignedCounterId', coalesce(nullif(o.assigned_counter_id, ''), ''),
    'assignedCounterName', coalesce(
      nullif(o.assigned_counter_name, ''),
      (
        select ch.counter_name
        from public.counter_heartbeats ch
        where ch.branch_id = o.branch_id
          and ch.last_seen_at > now() - interval '10 seconds'
        order by (ch.bw_ready or ch.colour_ready) desc, ch.queue_length asc, ch.counter_name asc
        limit 1
      ),
      nullif(b.counter_label, ''),
      'Main Counter'
    ),
    'assignedPrinterLabel', coalesce(nullif(o.assigned_printer_label, ''), ''),
    'upiId', b.upi_id,
    'created', o.created_at,
    'updated', o.updated_at,
    'expiresAt', (o.created_at + interval '24 hours'),
    'items', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'index', oi.item_index,
            'file', oi.file_name,
            'mime', oi.mime,
            'size', oi.size_bytes,
            'copies', oi.copies,
            'pages', oi.pages,
            'colour', oi.colour,
            'rate', oi.unit_rate,
            'price', oi.item_price,
            'printed', oi.printed,
            'fileDeleted', oi.file_deleted,
            'pageRange', oi.page_range,
            'duplex', oi.duplex,
            'pagesPerSheet', oi.pages_per_sheet,
            'fitA4', oi.fit_a4,
            'detectedPages', oi.detected_pages,
            'colourPages', oi.colour_pages,
            'tierApplied', oi.tier_applied,
            'splitGroup', oi.split_group,
            'assignedCounterId', coalesce(nullif(oi.assigned_counter_id, ''), ''),
            'assignedCounterName', coalesce(nullif(oi.assigned_counter_name, ''), ''),
            'assignedPrinterLabel', coalesce(nullif(oi.assigned_printer_label, ''), '')
          )
          order by oi.item_index asc
        )
        from public.order_items oi
        where oi.order_id = o.id
      ),
      '[]'::jsonb
    )
  )
  from public.orders o
  join public.shops s on s.id = o.shop_id
  join public.branches b on b.id = o.branch_id
  where o.id = p_order_id
    and length(coalesce(p_token_hash, '')) > 0
    and o.order_token_hash = p_token_hash;
$$;

revoke all on function public.get_customer_order(uuid, text) from public, anon, authenticated;
grant execute on function public.get_customer_order(uuid, text) to service_role;
