-- PrintSmart Arena P2 Print Options (page_range, duplex, pages_per_sheet, fit_a4, detected_pages)

-- 1. Extend public.order_items with P2 print settings
alter table public.order_items
  add column if not exists page_range text not null default '',
  add column if not exists duplex boolean not null default false,
  add column if not exists pages_per_sheet int not null default 1,
  add column if not exists fit_a4 boolean not null default true,
  add column if not exists detected_pages int;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'order_items_pages_per_sheet_check'
      and conrelid = 'public.order_items'::regclass
  ) then
    alter table public.order_items
      add constraint order_items_pages_per_sheet_check
      check (pages_per_sheet in (1, 2, 4));
  end if;
end $$;

-- 2. Update get_customer_order to return P2 print options per item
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
            'fileDeleted', oi.file_deleted,
            'pageRange', oi.page_range,
            'duplex', oi.duplex,
            'pagesPerSheet', oi.pages_per_sheet,
            'fitA4', oi.fit_a4,
            'detectedPages', oi.detected_pages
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
