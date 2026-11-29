set role authenticated;
set test.uid = '00000000-0000-0000-0000-000000000002';
set test.email = 'cashier@example.com';
insert into inventory (sku, name, price, stock) values ('S1', 'Status item', 10, 5);
select record_sale('Zed', '[{"sku":"S1","quantity":2,"totalPrice":20}]') ->> 'invoiceNo' as inv \gset
select set_sale_status(:'inv', 'Paid');
select t_ok((select status from sales where invoice_no = :'inv') = 'Paid' and (select stock from inventory where sku = 'S1') = 3, 'paid keeps stock');
select t_fails(format($$select set_sale_status(%L, 'Nonsense')$$, :'inv'));
select set_sale_status(:'inv', 'Voided');
select t_ok((select stock from inventory where sku = 'S1') = 5, 'void returns stock');
select t_fails(format($$select set_sale_status(%L, 'Voided')$$, :'inv'));
select t_fails(format($$select set_sale_status(%L, 'Paid')$$, :'inv'));
select t_ok((select stock from inventory where sku = 'S1') = 5, 'stock returned once');
select record_sale('Zed', '[{"sku":"S1","quantity":1,"totalPrice":10}]') ->> 'invoiceNo' as inv2 \gset
reset role;
delete from inventory where sku = 'S1';
set role authenticated;
select t_fails(format($$select set_sale_status(%L, 'Voided')$$, :'inv2'));
select t_ok((select status from sales where invoice_no = :'inv2') = 'Reserved', 'failed void changes nothing');
select t_fails($$select set_sale_status('INV-NOPE', 'Paid')$$);
set test.uid = '00000000-0000-0000-0000-000000000003';
select t_fails(format($$select set_sale_status(%L, 'Paid')$$, :'inv2'));
set role anon;
select t_fails(format($$select set_sale_status(%L, 'Paid')$$, :'inv2'));
reset role;
