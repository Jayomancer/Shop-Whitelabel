reset role;
delete from online_order_items; delete from online_orders; delete from sales; delete from inventory;
insert into inventory (sku, name, cost_price, price, stock) values ('U1', 'Lamp', 5, 10, 8);
update app_feature_flags set enabled = true where key = 'storefront';
insert into online_orders (id, order_no, status, stock_applied) values
  ('00000000-0000-0000-0000-0000000000a1', 'U-OLD', 'pending', false),
  ('00000000-0000-0000-0000-0000000000a2', 'U-NEW', 'pending', false),
  ('00000000-0000-0000-0000-0000000000a3', 'U-WAIT', 'pending', false),
  ('00000000-0000-0000-0000-0000000000a4', 'U-PAID', 'pending', false),
  ('00000000-0000-0000-0000-0000000000a5', 'U-MARKED', 'pending', false);
update inventory set stock = 10 where sku = 'U1';
update online_orders set phone = '09170002222';
insert into online_order_items (order_id, sku, item_name, quantity, unit_price, line_total)
  select id, 'U1', 'Lamp', 2, 10, 20 from online_orders where order_no <> 'U-WAIT';
set role authenticated;
set test.uid = '00000000-0000-0000-0000-000000000002';
set test.email = 'cashier@example.com';
select confirm_online_order(id) from online_orders where order_no in ('U-OLD', 'U-NEW', 'U-PAID', 'U-MARKED');
update online_orders set paid_at = now() where order_no = 'U-MARKED';
select record_online_order_sale(id) from online_orders where order_no = 'U-PAID';
select t_fails($$select release_unpaid_orders()$$);
reset role;
select t_ok((select count(*) = 4 from online_orders where confirmed_at is not null), 'confirming is stamped');
select t_ok((select stock from inventory where sku = 'U1') = 2, 'confirmed orders hold stock');
update online_orders set confirmed_at = now() - interval '4 days', created_at = now() - interval '9 days' where order_no <> 'U-NEW';
set role anon;
select t_fails($$select release_unpaid_orders()$$);
set role service_role;
select t_ok(release_unpaid_orders() = 0, 'switched off does nothing');
reset role;
update app_feature_flags set enabled = true where key = 'releaseorders';
insert into settings (key, value) values ('unpaidOrderDays', '5');
set role service_role;
select t_ok(release_unpaid_orders() = 0, 'saved days are used');
reset role;
update settings set value = 'nonsense' where key = 'unpaidOrderDays';
set role service_role;
select t_ok(release_unpaid_orders() = 1, 'only the old unpaid order');
select t_ok(release_unpaid_orders() = 0, 'released once');
set role anon;
select t_ok((track_public_order('U-NEW', '09170002222') ->> 'pay_by')::timestamptz between now() + interval '2 days' and now() + interval '4 days', 'buyer sees the pay-by day');
select t_ok(track_public_order('U-MARKED', '09170002222') @> '{"paid": true, "pay_by": null}', 'a paid order has no pay-by day');
select t_ok((select count(old_price) = 0 from public_store_products), 'visitors can read the old price');
select t_fails($$select cost_price from inventory$$);
select t_fails($$select paid_at from online_orders$$);
select t_fails($$select unpaid_order_days()$$);
reset role;
select t_ok((select stock from inventory where sku = 'U1') = 4, 'stock is back');
select t_ok((select string_agg(order_no || ':' || status, ',' order by order_no) from online_orders) = 'U-MARKED:confirmed,U-NEW:confirmed,U-OLD:cancelled,U-PAID:completed,U-WAIT:pending', 'others untouched');
select t_ok((select admin_note like '%within 3 day%' from online_orders where order_no = 'U-OLD'), 'note explains');
delete from settings where key = 'unpaidOrderDays';
