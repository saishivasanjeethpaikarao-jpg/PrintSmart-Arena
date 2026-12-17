-- PrintSmart Arena P1 Schema, RLS, RPCs, Storage & Cleanup
-- Safe to run on a fresh Supabase project (PostgreSQL 15+).

-- 1. Extensions
create extension if not exists pgcrypto;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
  end if;
exception
  when others then
    -- pg_cron may not be enabled or permitted on all plans; ignore safely.
    null;
end $$;

-- 2. Tables (every child table carries shop_id for fast, flat RLS)
create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_shops_owner_user_id on public.shops(owner_user_id);

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  slug text unique,
  name text not null default 'Main Counter',
  bw_rate numeric(8,2) not null default 2 check (bw_rate >= 0 and bw_rate <= 1000),
  colour_rate numeric(8,2) not null default 10 check (colour_rate >= 0 and colour_rate <= 1000),
  upi_id text not null default '',
  timezone text not null default 'Asia/Kolkata',
  token_date date not null default (now() at time zone 'Asia/Kolkata')::date,
  token_seq int not null default 0,
  theme text not null default 'violet',
  dark_mode boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_branches_shop_id on public.branches(shop_id);

create table if not exists public.printers (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null,
  role text not null default 'default',
  is_default boolean not null default false,
  last_seen_at timestamptz not null default now(),
  unique(branch_id, name)
);

create index if not exists idx_printers_shop_id on public.printers(shop_id);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  token_no int not null,
  token_date date not null default (now() at time zone 'Asia/Kolkata')::date,
  customer_name text not null default 'Walk-in',
  customer_phone text not null default '',
  file_summary text not null default '',
  file_count int not null default 1,
  total_price numeric(10,2) not null default 0,
  status text not null default 'Uploading'
    check (status in ('Uploading','Pending','Approved','PrintFailed','Printed','Rejected','Done')),
  order_token_hash text not null,
  source text not null default 'cloud' check (source in ('cloud','lan')),
  file_deleted boolean not null default false,
  rejected_reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz,
  printed_at timestamptz,
  unique(branch_id, token_date, token_no)
);

create index if not exists idx_orders_branch_created on public.orders(branch_id, created_at desc);
create index if not exists idx_orders_shop_status on public.orders(shop_id, status);
create index if not exists idx_orders_cleanup on public.orders(status, file_deleted) where file_deleted = false;

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  item_index int not null,
  file_name text not null,
  storage_path text not null,
  mime text not null,
  size_bytes bigint not null,
  copies int not null default 1 check (copies >= 1 and copies <= 500),
  pages int not null default 1 check (pages >= 1 and pages <= 2000),
  colour text not null default 'B/W' check (colour in ('B/W','Colour')),
  unit_rate numeric(8,2) not null,
  item_price numeric(10,2) not null,
  printed boolean not null default false,
  file_deleted boolean not null default false,
  unique(order_id, item_index)
);

create index if not exists idx_order_items_order_id on public.order_items(order_id);
create index if not exists idx_order_items_shop_id on public.order_items(shop_id);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null unique references public.shops(id) on delete cascade,
  plan text not null default 'trial',
  status text not null default 'trialing'
    check (status in ('trialing','active','past_due','expired')),
  trial_ends_at timestamptz not null default (now() + interval '30 days'),
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

-- Keep updated_at fresh automatically
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

drop trigger if exists trg_subscriptions_updated_at on public.subscriptions;
create trigger trg_subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- 3. Row-Level Security (RLS)
-- Zero anon policies on any table; strict per-shop isolation for authenticated owners.
alter table public.shops enable row level security;
alter table public.branches enable row level security;
alter table public.printers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.subscriptions enable row level security;

-- shops
drop policy if exists "shops_owner_all" on public.shops;
create policy "shops_owner_all"
  on public.shops
  for all
  to authenticated
  using (auth.uid() = owner_user_id)
  with check (auth.uid() = owner_user_id);

-- branches
drop policy if exists "branches_owner_all" on public.branches;
create policy "branches_owner_all"
  on public.branches
  for all
  to authenticated
  using (auth.uid() = (select s.owner_user_id from public.shops s where s.id = shop_id))
  with check (auth.uid() = (select s.owner_user_id from public.shops s where s.id = shop_id));

-- printers
drop policy if exists "printers_owner_all" on public.printers;
create policy "printers_owner_all"
  on public.printers
  for all
  to authenticated
  using (auth.uid() = (select s.owner_user_id from public.shops s where s.id = shop_id))
  with check (auth.uid() = (select s.owner_user_id from public.shops s where s.id = shop_id));

-- orders
drop policy if exists "orders_owner_all" on public.orders;
create policy "orders_owner_all"
  on public.orders
  for all
  to authenticated
  using (auth.uid() = (select s.owner_user_id from public.shops s where s.id = shop_id))
  with check (auth.uid() = (select s.owner_user_id from public.shops s where s.id = shop_id));

-- order_items
drop policy if exists "order_items_owner_all" on public.order_items;
create policy "order_items_owner_all"
  on public.order_items
  for all
  to authenticated
  using (auth.uid() = (select s.owner_user_id from public.shops s where s.id = shop_id))
  with check (auth.uid() = (select s.owner_user_id from public.shops s where s.id = shop_id));

-- subscriptions (read-only for authenticated owners; mutations only via service_role / bootstrap_shop)
drop policy if exists "subscriptions_owner_select" on public.subscriptions;
create policy "subscriptions_owner_select"
  on public.subscriptions
  for select
  to authenticated
  using (auth.uid() = (select s.owner_user_id from public.shops s where s.id = shop_id));

-- 4. Realtime publication
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'
    ) then
      alter publication supabase_realtime add table public.orders;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'order_items'
    ) then
      alter publication supabase_realtime add table public.order_items;
    end if;
  end if;
exception
  when others then
    null;
end $$;

-- 5. Security-Definer RPCs

-- 5a. Idempotent shop + default branch + 30-day trial bootstrap for authenticated owner
create or replace function public.bootstrap_shop(
  p_shop_name text default 'My Print Shop',
  p_bw_rate numeric default 2,
  p_colour_rate numeric default 10,
  p_upi_id text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_shop public.shops%rowtype;
  v_branch public.branches%rowtype;
  v_sub public.subscriptions%rowtype;
  v_shop_name text;
  v_bw numeric(8,2);
  v_colour numeric(8,2);
  v_upi text;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  -- Serialize concurrent first-login calls for the same user
  perform pg_advisory_xact_lock(hashtext(v_uid::text));

  v_shop_name := coalesce(nullif(btrim(left(p_shop_name, 120)), ''), 'My Print Shop');
  v_bw := round(greatest(0, least(1000, coalesce(p_bw_rate, 2))), 2);
  v_colour := round(greatest(0, least(1000, coalesce(p_colour_rate, 10))), 2);
  v_upi := coalesce(btrim(left(p_upi_id, 320)), '');

  select * into v_shop
  from public.shops
  where owner_user_id = v_uid
  order by created_at asc
  limit 1;

  if not found then
    insert into public.shops (owner_user_id, name)
    values (v_uid, v_shop_name)
    returning * into v_shop;
  end if;

  select * into v_branch
  from public.branches
  where shop_id = v_shop.id
  order by created_at asc
  limit 1;

  if not found then
    insert into public.branches (shop_id, name, bw_rate, colour_rate, upi_id)
    values (v_shop.id, 'Main Counter', v_bw, v_colour, v_upi)
    returning * into v_branch;
  end if;

  select * into v_sub
  from public.subscriptions
  where shop_id = v_shop.id;

  if not found then
    insert into public.subscriptions (shop_id, plan, status, trial_ends_at)
    values (v_shop.id, 'trial', 'trialing', now() + interval '30 days')
    on conflict (shop_id) do nothing;

    select * into v_sub
    from public.subscriptions
    where shop_id = v_shop.id;
  end if;

  return jsonb_build_object(
    'shop', to_jsonb(v_shop),
    'branch', to_jsonb(v_branch),
    'subscription', to_jsonb(v_sub)
  );
end;
$$;

revoke all on function public.bootstrap_shop(text, numeric, numeric, text) from public, anon;
grant execute on function public.bootstrap_shop(text, numeric, numeric, text) to authenticated, service_role;

-- 5b. Atomic daily token generator (service_role only)
create or replace function public.next_daily_token(p_branch_id uuid)
returns table(token_no int, token_date date)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tz text;
  v_cur_date date;
  v_cur_seq int;
  v_today date;
  v_next_seq int;
  v_max_existing int;
begin
  select b.timezone, b.token_date, b.token_seq
  into v_tz, v_cur_date, v_cur_seq
  from public.branches b
  where b.id = p_branch_id
  for update;

  if not found then
    raise exception 'Branch not found';
  end if;

  v_today := (now() at time zone coalesce(nullif(v_tz, ''), 'Asia/Kolkata'))::date;

  if v_cur_date is distinct from v_today then
    v_next_seq := 1;
  else
    v_next_seq := coalesce(v_cur_seq, 0) + 1;
  end if;

  select coalesce(max(o.token_no), 0)
  into v_max_existing
  from public.orders o
  where o.branch_id = p_branch_id
    and o.token_date = v_today;

  if v_next_seq <= v_max_existing then
    v_next_seq := v_max_existing + 1;
  end if;

  update public.branches
  set token_date = v_today,
      token_seq = v_next_seq
  where id = p_branch_id;

  return query select v_next_seq, v_today;
end;
$$;

revoke all on function public.next_daily_token(uuid) from public, anon, authenticated;
grant execute on function public.next_daily_token(uuid) to service_role;

-- 5c. Public branch info (zero owner email or PII)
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
    'bw', b.bw_rate,
    'colour', b.colour_rate,
    'upiId', b.upi_id,
    'theme', b.theme,
    'dark', b.dark_mode,
    'trialActive', coalesce(
      (sub.status = 'active' and (sub.current_period_end is null or sub.current_period_end > now()))
      or (sub.status = 'trialing' and sub.trial_ends_at > now()),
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

-- 5d. Safe customer order lookup by order_id + sha256(token) (service_role only)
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
    'fileCount', o.file_count,
    'file', o.file_summary,
    'fileDeleted', o.file_deleted,
    'rejectedReason', o.rejected_reason,
    'shopName', s.name,
    'branchName', b.name,
    'upiId', b.upi_id,
    'created', o.created_at,
    'updated', o.updated_at,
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
            'fileDeleted', oi.file_deleted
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

-- 5e. Expired storage object finder (service_role only)
-- Deletes 1h after finished_at for Printed/Rejected/Done, or 24h after created_at for Uploading/Pending.
-- Never touches Approved or PrintFailed.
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

-- 6. Storage Bucket & Storage RLS
insert into storage.buckets (id, name, public, file_size_limit)
values ('print-files', 'print-files', false, 26214400)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit;

-- Restrict authenticated shop owners to objects under {shop_id}/...
drop policy if exists "print_files_owner_select" on storage.objects;
create policy "print_files_owner_select"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'print-files'
    and (storage.foldername(name))[1] in (
      select s.id::text from public.shops s where s.owner_user_id = auth.uid()
    )
  );

drop policy if exists "print_files_owner_insert" on storage.objects;
create policy "print_files_owner_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'print-files'
    and (storage.foldername(name))[1] in (
      select s.id::text from public.shops s where s.owner_user_id = auth.uid()
    )
  );

drop policy if exists "print_files_owner_update" on storage.objects;
create policy "print_files_owner_update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'print-files'
    and (storage.foldername(name))[1] in (
      select s.id::text from public.shops s where s.owner_user_id = auth.uid()
    )
  )
  with check (
    bucket_id = 'print-files'
    and (storage.foldername(name))[1] in (
      select s.id::text from public.shops s where s.owner_user_id = auth.uid()
    )
  );

drop policy if exists "print_files_owner_delete" on storage.objects;
create policy "print_files_owner_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'print-files'
    and (storage.foldername(name))[1] in (
      select s.id::text from public.shops s where s.owner_user_id = auth.uid()
    )
  );
