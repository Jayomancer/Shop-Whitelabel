-- Fresh schema for ONE shop. Run once in a new Supabase project (SQL Editor).
-- Do not run this on a project that already holds shop data.

create table staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('superadmin', 'admin', 'staff'))
);

create table shop_config (
  id int primary key default 1 check (id = 1),
  brand jsonb not null default '{}'::jsonb
);

create table feature_flags (
  key text primary key,
  enabled boolean not null
);

create table inventory (
  sku text primary key check (sku <> '' and sku = btrim(sku)),
  name text not null check (name <> ''),
  category text not null default '',
  cost_price numeric(12,2) not null default 0 check (cost_price >= 0),
  price numeric(12,2) not null default 0 check (price >= 0),
  stock int not null default 0 check (stock >= 0),
  is_consigned boolean not null default false,
  supplier_name text not null default '',
  consign_percent numeric(5,2) check (consign_percent between 0 and 100),
  description text not null default '',
  image_url text not null default '',
  created_at timestamptz not null default now()
);

create sequence invoice_seq;

-- One row per item sold. Cost and consignor share are locked in at the time of sale.
create table sales (
  id bigint generated always as identity primary key,
  invoice_no text not null,
  date timestamptz not null default now(),
  customer_name text not null,
  sku text not null,
  item_name text not null,
  quantity int not null check (quantity > 0),
  total_cost numeric(12,2) not null,
  total_price numeric(12,2) not null check (total_price >= 0),
  discount_type text not null default 'none' check (discount_type in ('none', 'fixed', 'percent')),
  discount_value numeric(12,2) not null default 0,
  status text not null check (status in ('Reserved', 'Paid', 'Voided')),
  comments text not null default '',
  is_consigned boolean not null default false,
  consignor_percent numeric(5,2),
  created_by uuid not null
);
create index sales_invoice_idx on sales (invoice_no);

-- Helpers. security definer lets policies read staff/flags without recursion.
create function my_role() returns text
language sql stable security definer set search_path = public as
$$ select role from staff where user_id = auth.uid() $$;

-- A missing row means "use the default"; keep defaults in step with src/lib/features.ts.
create function feature_on(p_key text) returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select enabled from feature_flags where key = p_key), p_key <> 'consignment') $$;

alter table staff enable row level security;
alter table shop_config enable row level security;
alter table feature_flags enable row level security;
alter table inventory enable row level security;
alter table sales enable row level security;

-- Staff accounts are added from the SQL editor only; the app cannot grant roles.
create policy staff_read_self on staff for select to authenticated using (user_id = auth.uid());

create policy config_read on shop_config for select to authenticated using (my_role() is not null);
create policy config_insert on shop_config for insert to authenticated with check (my_role() in ('superadmin', 'admin'));
create policy config_update on shop_config for update to authenticated
  using (my_role() in ('superadmin', 'admin')) with check (my_role() in ('superadmin', 'admin'));

create policy flags_read on feature_flags for select to authenticated using (my_role() is not null);
create policy flags_insert on feature_flags for insert to authenticated with check (my_role() = 'superadmin');
create policy flags_update on feature_flags for update to authenticated
  using (my_role() = 'superadmin') with check (my_role() = 'superadmin');

-- Reading stays open to staff because the point of sale needs the item list.
create policy inventory_read on inventory for select to authenticated using (my_role() is not null);
create policy inventory_insert on inventory for insert to authenticated
  with check (my_role() is not null and feature_on('inventory'));
create policy inventory_update on inventory for update to authenticated
  using (my_role() is not null and feature_on('inventory'))
  with check (my_role() is not null and feature_on('inventory'));
create policy inventory_delete on inventory for delete to authenticated
  using (my_role() in ('superadmin', 'admin') and feature_on('inventory'));

-- Sales are written only through the functions below.
create policy sales_read on sales for select to authenticated using (my_role() is not null and feature_on('sales'));

-- Saves a whole cart in one transaction: all items succeed or none do.
create function record_sale(p_customer_name text, p_status text, p_comments text, p_items jsonb)
returns text
language plpgsql security definer set search_path = public as $$
declare
  line record;
  item inventory%rowtype;
  v_invoice text;
  v_prefix text;
  v_default_share numeric;
  v_gross numeric;
  v_discount numeric;
  v_type text;
  v_value numeric;
begin
  if my_role() is null then raise exception 'Not allowed.'; end if;
  if not feature_on('pos') then raise exception 'Point of sale is switched off.'; end if;
  if coalesce(btrim(p_customer_name), '') = '' then raise exception 'Customer name is required.'; end if;
  if p_status is null or p_status not in ('Paid', 'Reserved') then raise exception 'Invalid status.'; end if;
  if p_status = 'Reserved' and not feature_on('reservations') then raise exception 'Reservations are switched off.'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'The cart is empty.';
  end if;

  select coalesce(nullif(brand->>'invoicePrefix', ''), 'INV'), coalesce((brand->>'defaultConsignPercent')::numeric, 70)
    into v_prefix, v_default_share from shop_config where id = 1;
  v_invoice := coalesce(v_prefix, 'INV') || '-' || lpad(nextval('invoice_seq')::text, 6, '0');

  -- Sorted by SKU so two sales at once lock items in the same order.
  for line in
    select * from jsonb_to_recordset(p_items)
      as x(sku text, quantity int, unit_price numeric, discount_type text, discount_value numeric)
    order by sku
  loop
    select * into item from inventory where sku = line.sku for update;
    if not found then raise exception 'Item % was not found.', line.sku; end if;
    if line.quantity is null or line.quantity < 1 then raise exception 'Invalid quantity for %.', item.name; end if;
    if line.quantity > item.stock then raise exception 'Only % left of %.', item.stock, item.name; end if;
    if line.unit_price is null or line.unit_price < 0 then raise exception 'Invalid price for %.', item.name; end if;

    v_type := coalesce(line.discount_type, 'none');
    v_value := greatest(coalesce(line.discount_value, 0), 0);
    if v_type <> 'none' and not feature_on('discounts') then raise exception 'Discounts are switched off.'; end if;
    v_gross := round(line.unit_price * line.quantity, 2);
    v_discount := case v_type
      when 'fixed' then least(v_gross, round(v_value, 2))
      when 'percent' then round(v_gross * least(v_value, 100) / 100, 2)
      else 0 end;

    update inventory set stock = stock - line.quantity where sku = item.sku;

    insert into sales (invoice_no, customer_name, sku, item_name, quantity, total_cost, total_price,
      discount_type, discount_value, status, comments, is_consigned, consignor_percent, created_by)
    values (v_invoice, btrim(p_customer_name), item.sku, item.name, line.quantity, item.cost_price * line.quantity,
      v_gross - v_discount, v_type, v_value, p_status, coalesce(p_comments, ''), item.is_consigned,
      case when item.is_consigned then coalesce(item.consign_percent, v_default_share, 70) end, auth.uid());
  end loop;

  return v_invoice;
end $$;

-- Reserved -> Paid, or anything -> Voided (admins only; stock is returned once).
create function set_sale_status(p_invoice_no text, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_current text;
begin
  if my_role() is null then raise exception 'Not allowed.'; end if;
  if not feature_on('sales') then raise exception 'Sales history is switched off.'; end if;

  perform 1 from sales where invoice_no = p_invoice_no for update;
  select status into v_current from sales where invoice_no = p_invoice_no limit 1;
  if v_current is null then raise exception 'Invoice not found.'; end if;
  if v_current = 'Voided' then raise exception 'This invoice is already voided.'; end if;

  if p_status = 'Voided' then
    if my_role() not in ('superadmin', 'admin') then raise exception 'Only an admin can void a sale.'; end if;
    update inventory i set stock = i.stock + s.quantity
      from (select sku, sum(quantity)::int as quantity from sales where invoice_no = p_invoice_no group by sku) s
      where i.sku = s.sku;
  elsif p_status is distinct from 'Paid' then
    raise exception 'Invalid status change.';
  end if;

  update sales set status = p_status where invoice_no = p_invoice_no;
end $$;

-- Start from nothing, then grant only what the app needs.
revoke all on staff, shop_config, feature_flags, inventory, sales from anon, authenticated;
revoke all on sequence invoice_seq from anon, authenticated;
grant select on staff to authenticated;
grant select, insert, update on shop_config, feature_flags to authenticated;
grant select, insert, update, delete on inventory to authenticated;
grant select on sales to authenticated;
revoke execute on function my_role(), feature_on(text), record_sale(text, text, text, jsonb), set_sale_status(text, text) from public, anon;
grant execute on function my_role(), feature_on(text), record_sale(text, text, text, jsonb), set_sale_status(text, text) to authenticated;

insert into shop_config (id) values (1);
