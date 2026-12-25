-- Automatic release of unpaid online orders. Starts switched off (Settings, Automations).
begin;

alter table public.online_orders add column if not exists confirmed_at timestamptz;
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

-- Cancels confirmed orders that were not completed in time and puts their stock back.
-- Takes no input: the switch and the number of days come only from the shop's own settings.
create or replace function public.release_unpaid_orders() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_saved text;
  v_days integer := 3;
  v_count integer := 0;
  o record;
begin
  if not public.flag_enabled('releaseorders') then return 0; end if;
  select value::text into v_saved from public.settings where key = 'unpaidOrderDays';
  if v_saved ~ '^[0-9]{1,2}$' and v_saved::integer between 1 and 60 then v_days := v_saved::integer; end if;
  for o in select id, stock_applied from public.online_orders
           where status = 'confirmed' and sale_invoice_no is null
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

commit;

notify pgrst, 'reload schema';

select 'Done. Unpaid orders can now be released automatically.' as result;
