update app_feature_flags set enabled = true where key = 'storefront';
delete from sell_requests;
set role anon;
select submit_sell_request('{"name":"Ana","item":"Drone","category":"Gadgets","phone":"09175550000","asking":900}');
select t_fails($$select submit_sell_request(jsonb_build_object('name','Ana','item','Kite','phone','09175550000','asking',9,'category',repeat('x',61)))$$);
reset role;
select t_ok((select category = 'Gadgets' from sell_requests), 'category stored');
set role authenticated;
set test.uid = '00000000-0000-0000-0000-000000000002';
insert into inventory (sku, name) values ('SELL-1', 'Drone');
update sell_requests set status = 'accepted', moved_sku = 'SELL-1';
delete from inventory where sku = 'SELL-1';
select t_ok((select moved_sku = '' and removed_sku = 'SELL-1' from sell_requests), 'deleting the item is noticed');
-- A later item with the same code is not mistaken for it.
insert into inventory (sku, name) values ('SELL-1', 'Other');
select t_ok((select moved_sku = '' from sell_requests), 'a reused code stays unlinked');
delete from inventory where sku = 'SELL-1';
reset role;
