-- Runs after rules.sql (same users and helpers).
create or replace function public.t_fails(q text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then return; end;
  raise exception 'Should have failed: %', q;
end $$;
delete from sales; delete from inventory;
insert into inventory (sku, name, cost_price, price, stock, supplier_name) values ('A', 'Apple', 10, 20, 10, 'Secret'), ('B', 'Ball', 5, 9, 2, '');

-- Shopper places an order through the server key
set role service_role;
select submit_public_order('Sam', '0917-000-1111', null, '12 Some Street', null, '[{"sku":"A","quantity":2},{"sku":"B","quantity":1}]', 'key-0000000000000001') as o \gset
select submit_public_order('Sam', '0917-000-1111', null, '12 Some Street', null, '[{"sku":"A","quantity":2}]', 'key-0000000000000001');
select t_ok((select count(*) = 1 and max(total) = 49 from online_orders), 'order once, server price');
select t_ok((select stock from inventory where sku = 'A') = 10, 'pending order keeps stock');
select t_fails($$select submit_public_order('Sam', '09170001111', null, '12 Some Street', null, '[{"sku":"B","quantity":9}]', 'key-0000000000000002')$$);
select t_fails($$select submit_public_order('Sam', '09170001111', null, '12 Some Street', null, '[{"sku":"A","quantity":-1}]', 'key-0000000000000003')$$);
select t_ok((select count(*) from online_orders) = 1, 'failed orders leave nothing');
select order_no as no, id as oid from online_orders \gset
select t_ok((shopper_order_lookup(:'no', '09170001111') ->> 'can_change')::boolean, 'shopper can change');
select id as line from online_order_items where sku = 'A' \gset
select shopper_edit_order(:'no', '09170001111', jsonb_build_array(jsonb_build_object('id', :line, 'quantity', 3)), '14 New Street', null);
select t_ok((select total from online_orders) = 69, 'edit total');
select t_fails(format($$select shopper_order_lookup(%L, '09999999999')$$, :'no'));

-- Visitor
set role anon;
set test.uid = '';
set test.email = '';
select t_ok((select count(*) from public_store_products) = 2, 'visitor sees products');
select t_fails($$select cost_price from inventory$$);
select t_fails($$select supplier_name from inventory$$);
select t_fails($$select * from online_orders$$);
select t_fails($$select * from trade_offers$$);
select t_fails($$select * from expenses$$);
select t_fails($$select submit_public_order('x','1','','','','[]','k')$$);
select t_fails($$select shopper_cancel_order('x','1')$$);
select t_fails(format($$select confirm_online_order(%L)$$, :'oid'));
select t_fails($$select move_order_stock(gen_random_uuid(), 1)$$);
select t_fails($$select get_usage_stats()$$);
select t_fails($$update inventory set price = 0$$);
select t_ok((track_public_order(:'no', '0917 000 1111') ->> 'found')::boolean, 'track');
select t_ok(not (track_public_order(:'no', '12345') ->> 'found')::boolean, 'track wrong phone');
insert into landing_events (sid, event) values ('abc', 'view');
select t_fails($$select * from landing_events$$);
select count(*) from store_page_config;

-- Signed in but not staff
set role authenticated;
set test.uid = '00000000-0000-0000-0000-000000000003';
set test.email = 'stranger@example.com';
select t_ok((select count(*) from online_orders) + (select count(*) from public_store_products) + (select count(*) from expenses) = 0, 'stranger sees nothing');
select t_fails(format($$select confirm_online_order(%L)$$, :'oid'));

-- Staff
set test.uid = '00000000-0000-0000-0000-000000000002';
set test.email = 'cashier@example.com';
select t_ok((select count(*) from public_store_products) = 2 and (select count(*) from landing_events) = 1, 'staff reads');
select t_fails(format($$select record_online_order_sale(%L)$$, :'oid'));
select confirm_online_order(:'oid');
select t_ok((select stock from inventory where sku = 'A') = 7 and (select stock from inventory where sku = 'B') = 1, 'confirm takes stock');
select t_fails(format($$select delete_online_order(%L)$$, :'oid'));
select update_online_order_fulfillment(:'oid', 'shipped');
select t_ok((select fulfillment_packed_at is not null and fulfillment_delivered_at is null from online_orders), 'fulfillment times');
select update_online_order_admin_note(:'oid', 'hi');
select record_online_order_sale(:'oid');
select t_ok((select count(*) = 2 and sum(total_price) = 69 and bool_and(status = 'Paid') from sales), 'sale recorded');
select t_ok((select stock from inventory where sku = 'A') = 7, 'no double stock');
select t_fails(format($$select record_online_order_refund(%L, '[{"sku":"A","quantity":4}]', 'x')$$, :'oid'));
select record_online_order_refund(:'oid', '[{"sku":"A","quantity":1}]', 'broken');
select t_ok((select refund_status = 'partially_refunded' and refund_total = 20 from online_orders), 'partial refund');
select t_fails($$update sales set status = 'Voided'$$);
select record_online_order_refund(:'oid', '[{"sku":"A","quantity":2},{"sku":"B","quantity":1}]', 'all');
select t_ok((select refund_status = 'refunded' from online_orders) and (select bool_and(status = 'Voided') from sales), 'full refund voids');
select t_ok((select stock from inventory where sku = 'A') = 10 and (select stock from inventory where sku = 'B') = 2, 'refund returns stock');

insert into expenses (category, description, amount) values ('x', 'y', 1);
insert into consignment_settlements (sale_id, status) values ('1', 'pending') on conflict (sale_id) do update set status = 'remitted';
insert into cash_transactions (occurred_at, type, account, amount, transfer_id) values (current_date, 'in', 'Cash on Hand', 5, 't');
insert into money_savings_contributions (fund_id, amount) select id, 5 from money_savings_funds;
insert into store_page_config (id, config) values (true, '{"a":1}') on conflict (id) do update set config = excluded.config;
insert into store_page_versions (kind, config) values ('draft', '{}');
insert into referral_links (name, code) values ('R', 'ABCD');
insert into referral_items (link_id, sku, reward) select id, 'A', 5 from referral_links;
select t_ok((get_usage_stats() ->> 'inventory_rows')::int = 2, 'usage');

set role anon;
set test.uid = '';
select t_ok(get_referral_link('abcd') ->> 'name' = 'R', 'referral link');
select t_ok((select config ->> 'a' from store_page_config) = '1', 'visitor reads page');
select t_fails($$update store_page_config set config = '{}'$$);
select t_fails($$select * from referral_links$$);
reset role;
update app_feature_flags set enabled = false where key in ('storefront', 'landing');
set role anon;
select t_ok((select count(*) from public_store_products) = 0, 'switched off hides products');
reset role;
