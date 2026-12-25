-- Paid orders, automatic release of unpaid ones (starts switched off), pay-by dates and crossed-out old prices.
-- Safe to run again, also after an earlier copy of this file.
begin;

alter table public.online_orders add column if not exists confirmed_at timestamptz,
  add column if not exists paid_at timestamptz;
-- Orders already confirmed start counting from today, so nothing is cancelled by surprise.
update public.online_orders set confirmed_at = now() where status = 'confirmed' and confirmed_at is null;

create or replace function public.stamp_order_confirmed() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'confirmed' and old.status is distinct from 'confirmed' then new.confirmed_at := now(); end if;
  return new;
end $$;
drop trigger if exists stamp_order_confirmed on public.online_orders;
create trigger stamp_order_confirmed before update of status on public.online_orders
  for each row execute function public.stamp_order_confirmed();

insert into public.app_feature_flags (key, enabled) values ('releaseorders', false) on conflict (key) do nothing;

-- The saved number of days, or 3 when it is missing or makes no sense.
create or replace function public.unpaid_order_days() returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((select case when value::text ~ '^([1-9]|[1-5][0-9]|60)$' then value::text::integer end
                   from public.settings where key = 'unpaidOrderDays'), 3)
$$;
revoke all on function public.unpaid_order_days() from public, anon, authenticated;

-- Cancels confirmed orders that were not paid in time and puts their stock back.
-- Takes no input: the switch and the number of days come only from the shop's own settings.
create or replace function public.release_unpaid_orders() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_days integer := public.unpaid_order_days();
  v_count integer := 0;
  o record;
begin
  if not public.flag_enabled('releaseorders') then return 0; end if;
  for o in select id, stock_applied from public.online_orders
           where status = 'confirmed' and sale_invoice_no is null and paid_at is null
             and confirmed_at < now() - make_interval(days => v_days)
           order by confirmed_at for update skip locked loop
    if o.stock_applied then perform public.move_order_stock(o.id, 1); end if;
    update public.online_orders set status = 'cancelled', stock_applied = false,
      admin_note = left(concat_ws(E'\n', nullif(admin_note, ''), 'Cancelled automatically: not paid within ' || v_days || ' day(s).'), 1000)
      where id = o.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
revoke all on function public.release_unpaid_orders() from public, anon, authenticated;
grant execute on function public.release_unpaid_orders() to service_role;

-- Buyers who track an order see whether it is paid, or the day to pay by while the automation is on.
create or replace function public.track_public_order(p_order_no text, p_phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.online_orders;
begin
  select * into o from public.online_orders
   where order_no = upper(btrim(p_order_no)) and char_length(public.digits(p_phone)) >= 5
     and public.digits(phone) = public.digits(p_phone);
  if not found then return jsonb_build_object('found', false); end if;
  return jsonb_build_object('found', true, 'order_no', o.order_no, 'created_at', o.created_at,
    'status', o.status, 'total', o.total, 'fulfillment_status', o.fulfillment_status,
    'sales_status', (select s.status from public.sales s where s.invoice_no = o.sale_invoice_no limit 1),
    'paid', o.paid_at is not null,
    'pay_by', case when o.status = 'confirmed' and o.paid_at is null and public.flag_enabled('releaseorders')
      then o.confirmed_at + make_interval(days => public.unpaid_order_days()) end);
end $$;

-- The price before a drop, shown crossed out in the online store.
alter table public.inventory add column if not exists old_price numeric;
grant select (old_price) on public.inventory to anon;
create or replace view public.public_store_products with (security_invoker = true) as
  select sku, name, category, price, stock, image_url, image_urls, description, created_at,
         item_condition, extra_categories, old_price
  from public.inventory;

commit;

notify pgrst, 'reload schema';

select 'Done. Paid orders, pay-by dates and price drops are ready.' as result;
