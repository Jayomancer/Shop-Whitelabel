-- The online store starts switched off.
update app_feature_flags set enabled = true where key = 'storefront';
set role anon;
select t_fails($$select * from sell_requests$$);
select t_fails($$insert into sell_requests (name, item_name, asking) values ('Mia', 'Camera', 5)$$);
select submit_sell_request('{"name":"Mia","item":"Camera","phone":"0917 123 4567","asking":1500,"photos":["data:image/jpeg;base64,/9j/AAAA"]}');
-- The same request again is not stored twice.
select submit_sell_request('{"name":"Mia","item":"Camera","phone":"0917 123 4567","asking":1500}');
select t_fails($$select submit_sell_request('{"name":"Mia","item":"Lens","asking":10}')$$);
select t_fails($$select submit_sell_request('{"name":"Mia","item":"Lens","phone":"09171234567","asking":0}')$$);
select t_fails($$select submit_sell_request('{"name":"Mia","item":"Lens","phone":"09171234567","asking":"10"}')$$);
select t_fails($$select submit_sell_request('{"name":"Mia","item":"Lens","phone":"09171234567","asking":10,"photos":["https://example.com/a.jpg"]}')$$);
select t_fails($$select submit_sell_request('{"name":"Mia","item":"Lens","phone":"09171234567","asking":10,"honeypot":"x"}')$$);
select submit_sell_request('{"name":"Mia","item":"Lens","phone":"09171234567","asking":10}');
select submit_sell_request('{"name":"Mia","item":"Bag","phone":"0917-123-4567","asking":10}');
-- A fourth request in a day from one phone is refused.
select t_fails($$select submit_sell_request('{"name":"Mia","item":"Hat","phone":"09171234567","asking":10}')$$);
reset role;
select t_ok((select count(*) from sell_requests) = 3, 'three requests stored');
select t_ok((select status = 'new' and cardinality(photos) = 1 from sell_requests where item_name = 'Camera'), 'stored as new with its photo');
set role authenticated;
set test.uid = '00000000-0000-0000-0000-000000000002';
select t_ok((select count(*) from sell_requests) = 3, 'staff read requests');
update sell_requests set status = 'accepted' where item_name = 'Camera';
set test.uid = '00000000-0000-0000-0000-000000000003';
select t_ok((select count(*) from sell_requests) = 0, 'strangers see nothing');
reset role;
update app_feature_flags set enabled = false where key = 'sellrequests';
set role anon;
select t_fails($$select submit_sell_request('{"name":"Ben","item":"Radio","phone":"09990001111","asking":10}')$$);
reset role;
update app_feature_flags set enabled = true where key = 'sellrequests';
update app_feature_flags set enabled = false where key = 'storefront';
set role anon;
select t_fails($$select submit_sell_request('{"name":"Ben","item":"Radio","phone":"09990001111","asking":10}')$$);
reset role;
