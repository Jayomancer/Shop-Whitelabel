delete from sell_requests;
set role anon;
select t_fails($$select submit_sell_request('{"name":"Ana","item":"Drone","phone":"09175550000","asking":900}')$$);
select t_fails($$select submit_sell_request('{"name":"Ana","item":"Drone","phone":"09175550000","asking":900,"agreed":"true","terms":"I own this item and agree to the terms."}')$$);
select t_fails($$select submit_sell_request('{"name":"Ana","item":"Drone","phone":"09175550000","asking":900,"agreed":true,"terms":""}')$$);
select submit_sell_request('{"name":"Ana","item":"Drone","phone":"09175550000","asking":900,"agreed":true,"terms":"I own this item and agree to the terms."}');
reset role;
select t_ok((select count(*) = 1 and bool_and(agreed_at is not null and agreed_terms like 'I own%') from sell_requests), 'agreement stored');
