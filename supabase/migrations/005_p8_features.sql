-- PrintSmart Arena P8 Features: Finishing Add-ons, Bulk Tiers, Mixed B/W+Colour Split,
-- Cross-Device Approve Lock, Refund/Reprint Tracking, and Push Subscriptions.
-- Idempotent migration safe for re-runs.

-- 1. Extend public.branches with finishing rates, bulk tier pricing, and counter label
alter table public.branches
  add column if not exists finish_binding numeric(8,2) default 0,
  add column if not exists finish_lamination numeric(8,2) default 0,
  add column if not exists finish_staple numeric(8,2) default 0,
  add column if not exists finish_photo_paper numeric(8,2) default 0,
  add column if not exists tier_after integer default 0,
  add column if not exists tier_bw_rate numeric(8,2) default 0,
  add column if not exists tier_colour_rate numeric(8,2) default 0,
  add column if not exists counter_label text default 'Main Counter';

-- 2. Extend public.orders with finishing, cross-device lock, and refund/reprint fields
alter table public.orders
  add column if not exists finishing jsonb not null default '[]'::jsonb,
  add column if not exists finishing_price numeric(10,2) not null default 0,
  add column if not exists locked_by_device text,
  add column if not exists locked_at timestamptz,
  add column if not exists refund_amount numeric(10,2) not null default 0,
  add column if not exists reprint_total numeric(10,2) not null default 0;

-- 3. Extend public.order_items with mixed colour split & bulk tier metadata
alter table public.order_items
  add column if not exists colour_pages text not null default '',
  add column if not exists tier_applied boolean not null default false,
  add column if not exists split_group text not null default '';

-- 4. Push Subscriptions table + strict RLS
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references public.shops(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete cascade,
  order_id uuid references public.orders(id) on delete cascade,
  role text not null check (role in ('owner', 'customer')),
  endpoint text not null,
  p256dh text not null default '',
  auth text not null default '',
  created_at timestamptz not null default now()
);

create unique index if not exists idx_push_subscriptions_endpoint_target
  on public.push_subscriptions (endpoint, coalesce(order_id, branch_id));

create index if not exists idx_push_subscriptions_branch_role
  on public.push_subscriptions (branch_id, role);

create index if not exists idx_push_subscriptions_order_role
  on public.push_subscriptions (order_id, role);

alter table public.push_subscriptions enable row level security;

revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated, service_role;

drop policy if exists "push_subscriptions_owner_all" on public.push_subscriptions;
create policy "push_subscriptions_owner_all"
  on public.push_subscriptions
  for all
  to authenticated
  using (
    role = 'owner'
    and auth.uid() = (select s.owner_user_id from public.shops s where s.id = shop_id)
  )
  with check (
    role = 'owner'
    and auth.uid() = (select s.owner_user_id from public.shops s where s.id = shop_id)
  );

-- 5. Atomic cross-device Approve lock RPC (90-second lease)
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

  if v_order.locked_by_device is not null
     and v_order.locked_by_device <> v_device
     and v_order.locked_at is not null
     and v_order.locked_at > v_now - interval '90 seconds' then
    return jsonb_build_object(
      'ok', false,
      'error', 'Already approved on another device',
      'lockedBy', v_order.locked_by_device,
      'lockedAt', v_order.locked_at
    );
  end if;

  if v_order.status = 'Approved' and v_order.locked_by_device is distinct from v_device then
    return jsonb_build_object(
      'ok', false,
      'error', 'Already approved on another device',
      'lockedBy', coalesce(v_order.locked_by_device, 'another device')
    );
  end if;

  if v_order.status in ('Printed', 'Done', 'Rejected') then
    return jsonb_build_object(
      'ok', false,
      'error', 'Order can no longer be approved',
      'status', v_order.status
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

-- 6. Update get_public_branch to expose finishing, tiers, and counterLabel
create or replace function public.get_public_branch(p_branch_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', b.id,
    'shop_id', b.shop_id,
    'shop_name', s.name,
    'branch_name', b.name,
    'counterLabel', coalesce(nullif(b.counter_label, ''), 'Main Counter'),
    'bw', b.bw_rate,
    'colour', b.colour_rate,
    'upiId', b.upi_id,
    'theme', b.theme,
    'dark', b.dark_mode,
    'finishing', jsonb_build_object(
      'binding', coalesce(b.finish_binding, 0),
      'lamination', coalesce(b.finish_lamination, 0),
      'staple', coalesce(b.finish_staple, 0),
      'photoPaper', coalesce(b.finish_photo_paper, 0)
    ),
    'tiers', jsonb_build_object(
      'after', coalesce(b.tier_after, 0),
      'bw', coalesce(b.tier_bw_rate, 0),
      'colour', coalesce(b.tier_colour_rate, 0)
    ),
    'plan', coalesce(sub.plan, 'trial'),
    'cloudPlanRequired', coalesce(
      not coalesce(sub.revoked, false)
      and sub.status = 'active'
      and sub.plan = 'lifetime_offline'
      and (sub.cloud_until is null or sub.cloud_until <= now()),
      false
    ),
    'trialActive', coalesce(
      not coalesce(sub.revoked, false)
      and (
        (
          sub.status = 'active'
          and (
            coalesce(sub.cloud_until, sub.current_period_end, sub.paid_until) is null
            or coalesce(sub.cloud_until, sub.current_period_end, sub.paid_until) > now()
          )
          and (
            sub.plan <> 'lifetime_offline'
            or (sub.cloud_until is not null and sub.cloud_until > now())
          )
        )
        or (sub.status = 'trialing' and sub.trial_ends_at > now())
      ),
      false
    )
  )
  from public.branches b
  join public.shops s on s.id = b.shop_id
  left join public.subscriptions sub on sub.shop_id = b.shop_id
  where b.id = p_branch_id;
$$;

revoke all on function public.get_public_branch(uuid) from public;
grant execute on function public.get_public_branch(uuid) to anon, authenticated, service_role;

-- 7. Update get_customer_order to expose expiresAt, finishing, finishingPrice, lockedByDevice, and item split/tier fields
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
            'splitGroup', oi.split_group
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
