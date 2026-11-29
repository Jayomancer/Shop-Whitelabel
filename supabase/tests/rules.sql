-- Local test only. Run after stub.sql and schema.sql. Stops at the first failed check.
\set ON_ERROR_STOP on
insert into auth.users values
  ('00000000-0000-0000-0000-00000000000a', 'super@x.test'),
  ('00000000-0000-0000-0000-00000000000b', 'staff@x.test'),
  ('00000000-0000-0000-0000-00000000000c', 'stranger@x.test');
insert into staff values ('00000000-0000-0000-0000-00000000000a', 'superadmin'), ('00000000-0000-0000-0000-00000000000b', 'staff');
insert into inventory (sku, name, cost_price, price, stock) values ('A', 'Alpha', 50, 100, 3), ('B', 'Beta', 10, 20, 1);

create function pg_temp.fails(q text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then return; end;
  raise exception 'expected failure: %', q;
end $$;
create function pg_temp.is(ok boolean, label text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FAILED: %', label; end if; raise notice 'ok - %', label; end $$;

set role authenticated;

-- A signed-in account that is not staff
set test.uid = '00000000-0000-0000-0000-00000000000c';
select pg_temp.is((select count(*) = 0 from inventory), 'stranger sees no items');
select pg_temp.fails($q$select record_sale('X','Paid','','[{"sku":"A","quantity":1,"unit_price":100}]')$q$);
select pg_temp.fails($q$insert into staff values ('00000000-0000-0000-0000-00000000000c','superadmin')$q$);

-- Staff
set test.uid = '00000000-0000-0000-0000-00000000000b';
select pg_temp.is(record_sale('Ana','Reserved','',
  '[{"sku":"A","quantity":2,"unit_price":100,"discount_type":"percent","discount_value":10}]') = 'INV-000001', 'sale saved');
select pg_temp.is((select stock = 1 from inventory where sku = 'A'), 'stock reduced');
select pg_temp.is((select total_price = 180 and total_cost = 100 from sales), 'totals computed');
select pg_temp.fails($q$select record_sale('Ana','Paid','','[{"sku":"A","quantity":1,"unit_price":100},{"sku":"B","quantity":9,"unit_price":20}]')$q$);
select pg_temp.is((select stock = 1 from inventory where sku = 'A'), 'failed cart changes nothing');
select pg_temp.fails($q$select record_sale('Ana','Paid','','[{"sku":"A","quantity":1,"unit_price":100},{"sku":"A","quantity":1,"unit_price":100}]')$q$);
select pg_temp.fails($q$select record_sale('Ana',null,'','[{"sku":"A","quantity":1,"unit_price":100}]')$q$);
select pg_temp.fails($q$update sales set total_price = 0$q$);
select pg_temp.fails($q$select set_sale_status('INV-000001','Voided')$q$);
select pg_temp.fails($q$insert into feature_flags values ('pos', false)$q$);
delete from inventory where sku = 'B';
select pg_temp.is((select count(*) = 2 from inventory), 'staff cannot delete items');
select set_sale_status('INV-000001','Paid');
select pg_temp.is((select status = 'Paid' from sales), 'marked paid');

-- Superadmin
set test.uid = '00000000-0000-0000-0000-00000000000a';
select set_sale_status('INV-000001','Voided');
select pg_temp.is((select stock = 3 from inventory where sku = 'A'), 'void returns stock');
select pg_temp.fails($q$select set_sale_status('INV-000001','Voided')$q$);
insert into feature_flags values ('discounts', false);
select pg_temp.fails($q$select record_sale('Ana','Paid','','[{"sku":"A","quantity":1,"unit_price":100,"discount_type":"fixed","discount_value":5}]')$q$);
insert into feature_flags values ('pos', false);
select pg_temp.fails($q$select record_sale('Ana','Paid','','[{"sku":"A","quantity":1,"unit_price":100}]')$q$);

reset role;
set role anon;
select pg_temp.fails($q$select * from inventory$q$);
select pg_temp.fails($q$select record_sale('X','Paid','','[]')$q$);
