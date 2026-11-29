insert into auth.users values
  ('00000000-0000-0000-0000-000000000001', 'Boss@example.com'),
  ('00000000-0000-0000-0000-000000000002', 'cashier@example.com'),
  ('00000000-0000-0000-0000-000000000003', 'stranger@example.com');
insert into public.staff values
  ('00000000-0000-0000-0000-000000000001', 'superadmin'),
  ('00000000-0000-0000-0000-000000000002', 'cashier');
insert into public.app_superadmins values ('Boss@example.com');

create function public.t_fails(q text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then return; end;
  raise exception 'Should have failed: %', q;
end $$;
create function public.t_ok(c boolean, label text) returns void language plpgsql as $$
begin if c is not true then raise exception 'Check failed: %', label; end if; end $$;

-- Cashier (normal staff)
set role authenticated;
set test.uid = '00000000-0000-0000-0000-000000000002';
set test.email = 'cashier@example.com';

insert into inventory (sku, name, cost_price, price, stock) values ('A', 'Apple', 10, 20, 5), ('B', 'Ball', 5, 9, 2);
select record_sale('Ana', '[{"sku":"A","itemName":"Apple","quantity":2,"totalCost":"0","totalPrice":"35.00","discountType":"fixed","discountVal":5,"isConsigned":false,"consignorPercent":""}]');
select t_ok((select stock from inventory where sku = 'A') = 3, 'sale lowers stock');
select t_ok((select total_cost = 20 and total_price = 35 and invoice_no = 'INV-000001' from sales), 'sale row values');
select t_fails($$select record_sale('Ana', '[{"sku":"A","quantity":1,"totalPrice":1},{"sku":"B","quantity":9,"totalPrice":1}]')$$);
select t_ok((select stock from inventory where sku = 'A') = 3 and (select count(*) from sales) = 1, 'failed sale changes nothing');
select t_fails($$select record_sale('', '[{"sku":"A","quantity":1,"totalPrice":1}]')$$);
select t_fails($$select record_sale('Ana', '[]')$$);
select t_fails($$select record_sale('Ana', '[{"sku":"A","quantity":-1,"totalPrice":1}]')$$);
select t_fails($$select record_sale('Ana', '[{"sku":"A","quantity":1,"totalPrice":-1}]')$$);
select t_fails($$select record_sale('Ana', '[{"sku":"NOPE","quantity":1,"totalPrice":1}]')$$);

-- Live selling: one invoice per customer, typed items allowed
select record_batch_transactions('Live', '[
  {"customerName":"Ben","liveCode":"L1","secondMiner":"Cy","sku":"B","itemName":"Ball","totalPrice":"9","totalCost":"5"},
  {"customerName":"Dee","sku":"","itemName":"Mystery box","totalPrice":"50","totalCost":"0"},
  {"customerName":"Ben","sku":"A","itemName":"Apple","totalPrice":"20","totalCost":"10"}]');
select t_ok((select count(distinct invoice_no) from sales where tx_mode = 'Live') = 2, 'one invoice per customer');
select t_ok((select count(*) from customers where name in ('Ben', 'Dee')) = 2, 'live customers saved');
select t_ok((select stock from inventory where sku = 'A') = 2 and (select stock from inventory where sku = 'B') = 1, 'live lowers stock');

-- Edit keeps live details and corrects stock
select edit_sale((select invoice_no from sales where sku = 'B'), 'Ben B', 'edited', now(),
  '[{"sku":"B","itemName":"Ball","quantity":2,"totalCost":"10","totalPrice":"18"}]');
select t_ok((select stock from inventory where sku = 'B') = 0 and (select stock from inventory where sku = 'A') = 3, 'edit stock');
select t_ok((select live_code = 'L1' and second_miner = 'Cy' and tx_mode = 'Live' and total_cost = 10 from sales where sku = 'B'), 'edit keeps details');

-- Delete returns stock; paid invoices are locked
select delete_sale((select invoice_no from sales where sku = 'B'));
select t_ok((select stock from inventory where sku = 'B') = 2, 'delete returns stock');
update sales set status = 'Paid' where invoice_no = 'INV-000001';
select t_fails($$select delete_sale('INV-000001')$$);
select t_fails($$select edit_sale('INV-000001', 'Ana', '', now(), '[{"sku":"A","quantity":1,"totalPrice":1}]')$$);

-- Customers
insert into customers (name) values ('Ana');
select t_ok(rename_customer('Ana', 'Anna') ->> 'status' = 'success', 'rename');
select t_ok((select customer_name from sales where invoice_no = 'INV-000001') = 'Anna', 'rename updates sales');
select t_ok(rename_customer('Anna', 'Ben') ->> 'status' = 'error', 'no duplicate names');

-- Settings, and the void helper table
insert into settings values ('businessPhone', '1') on conflict (key) do update set value = excluded.value;
select t_ok((select count(*) from online_orders) = 0, 'orders readable');

-- A cashier is not a superadmin
select t_ok((select count(*) from app_superadmins) = 0, 'cashier is not superadmin');
update app_feature_flags set enabled = true where key = 'storefront';
select t_ok(not (select enabled from app_feature_flags where key = 'storefront'), 'cashier cannot change switches');
select t_fails($$insert into app_superadmins values ('cashier@example.com')$$);
select t_fails($$insert into staff values ('00000000-0000-0000-0000-000000000003', 'admin')$$);
select t_fails($$update staff set role = 'superadmin'$$);

-- Superadmin
set test.uid = '00000000-0000-0000-0000-000000000001';
set test.email = 'boss@example.com';
select t_ok((select count(*) from app_superadmins) = 1, 'superadmin detected');
update app_feature_flags set enabled = true where key = 'money';
select t_ok((select enabled from app_feature_flags where key = 'money'), 'superadmin changes switch');

-- Signed in but not staff
set test.uid = '00000000-0000-0000-0000-000000000003';
set test.email = 'stranger@example.com';
select t_ok((select count(*) from inventory) + (select count(*) from sales) + (select count(*) from customers) + (select count(*) from settings) = 0, 'stranger sees nothing');
select t_fails($$insert into inventory (sku, name) values ('Z', 'z')$$);
select t_fails($$select record_sale('X', '[{"sku":"","itemName":"x","totalPrice":1}]')$$);

-- Not signed in
set role anon;
set test.uid = '';
select t_ok((select count(*) from app_feature_flags) = 13, 'visitors read switches');
select t_fails($$select * from inventory$$);
select t_fails($$select * from sales$$);
select t_fails($$select record_sale('X', '[]')$$);
select t_fails($$update app_feature_flags set enabled = true$$);
reset role;
