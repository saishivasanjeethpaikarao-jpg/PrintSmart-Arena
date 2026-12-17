-- PrintSmart Arena P5 Licensing & Anti-Trial-Farming Schema

-- 1. Extend public.subscriptions with P5 licensing columns & updated plan constraint
do $$
declare
  r record;
begin
  for r in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.subscriptions'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ~* '\yplan\y'
  loop
    execute format('alter table public.subscriptions drop constraint if exists %I', r.conname);
  end loop;
end $$;

alter table public.subscriptions
  drop constraint if exists subscriptions_plan_check;

alter table public.subscriptions
  add constraint subscriptions_plan_check
  check (plan in ('trial','1m','3m','6m','1y','lifetime_offline','custom'));

alter table public.subscriptions
  add column if not exists paid_until timestamptz,
  add column if not exists cloud_until timestamptz,
  add column if not exists revoked boolean not null default false,
  add column if not exists last_machine_hash text,
  add column if not exists device_resets integer not null default 0,
  add column if not exists phone text not null default '';

-- 2. Machine-bound trial ledger (service_role only — zero client RLS policies)
create table if not exists public.trial_machines (
  machine_hash text primary key,
  first_shop_id uuid references public.shops(id) on delete set null,
  phone text not null default '',
  trial_started_at timestamptz not null default now(),
  trial_ends_at timestamptz not null default (now() + interval '30 days'),
  revoked boolean not null default false,
  last_seen_at timestamptz default now(),
  note text not null default ''
);

create index if not exists idx_trial_machines_phone
  on public.trial_machines(phone)
  where phone <> '';

alter table public.trial_machines enable row level security;
revoke all on public.trial_machines from public, anon, authenticated;

-- 3. Update bootstrap_shop with optional p_phone (backward-compatible with 4-arg callers)
drop function if exists public.bootstrap_shop(text, numeric, numeric, text);

create or replace function public.bootstrap_shop(
  p_shop_name text default 'My Print Shop',
  p_bw_rate numeric default 2,
  p_colour_rate numeric default 10,
  p_upi_id text default '',
  p_phone text default ''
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
  v_phone text;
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
  v_phone := coalesce(btrim(left(regexp_replace(coalesce(p_phone, ''), '[\x00-\x1F\x7F<>]', '', 'g'), 32)), '');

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
    insert into public.subscriptions (shop_id, plan, status, trial_ends_at, phone)
    values (v_shop.id, 'trial', 'trialing', now() + interval '30 days', v_phone)
    on conflict (shop_id) do nothing;

    select * into v_sub
    from public.subscriptions
    where shop_id = v_shop.id;
  elsif v_phone <> '' and v_sub.phone is distinct from v_phone then
    update public.subscriptions
    set phone = v_phone
    where id = v_sub.id
    returning * into v_sub;
  end if;

  return jsonb_build_object(
    'shop', to_jsonb(v_shop),
    'branch', to_jsonb(v_branch),
    'subscription', to_jsonb(v_sub)
  );
end;
$$;

revoke all on function public.bootstrap_shop(text, numeric, numeric, text, text) from public, anon;
grant execute on function public.bootstrap_shop(text, numeric, numeric, text, text) to authenticated, service_role;

-- 4. Update get_public_branch to enforce revoked, paid_until, cloud_until, and lifetime_offline Cloud QR gate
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
