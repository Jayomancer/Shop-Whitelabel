set role authenticated;
set test.uid = '00000000-0000-0000-0000-000000000002';
update sell_requests set moved_sku = 'CAM-1' where item_name = 'Camera';
select t_ok((select moved_sku = 'CAM-1' from sell_requests where item_name = 'Camera'), 'staff mark a request as moved');
select t_ok((select count(*) from sell_requests where moved_sku = '') = 2, 'others are not moved');
reset role;
set role anon;
select t_fails($$update sell_requests set moved_sku = 'X'$$);
reset role;
