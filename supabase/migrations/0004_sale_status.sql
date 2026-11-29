-- Changes an invoice's status in one step. Voiding returns stock and cancels a linked online order;
-- if any part fails, nothing changes. Runs with the signed-in user's rights.
create or replace function public.set_sale_status(p_invoice_no text, p_status text) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_missing text;
begin
  if not public.is_staff() then raise exception 'Not allowed.'; end if;
  if p_status is null or p_status not in ('Pending', 'Reserved', 'Paid', 'Packed', 'Shipped', 'Delivered', 'Voided') then
    raise exception 'Unknown status.';
  end if;
  perform 1 from public.sales where invoice_no = p_invoice_no for update;
  if not found then raise exception 'Invoice not found.'; end if;
  if exists (select 1 from public.sales where invoice_no = p_invoice_no and status = 'Voided') then
    raise exception 'This invoice is voided and cannot change.';
  end if;

  if p_status = 'Voided' then
    perform 1 from public.inventory
      where sku in (select sku from public.sales where invoice_no = p_invoice_no) order by sku for update;
    select s.sku into v_missing from public.sales s
      where s.invoice_no = p_invoice_no and s.sku <> ''
        and not exists (select 1 from public.inventory i where i.sku = s.sku)
      limit 1;
    if v_missing is not null then
      raise exception 'Cannot return stock: item % is no longer in inventory.', v_missing;
    end if;
  end if;

  -- Status first: the refund guard on sales can stop the change before stock moves.
  update public.sales set status = p_status where invoice_no = p_invoice_no;

  if p_status = 'Voided' then
    perform public.return_invoice_stock(p_invoice_no);
    update public.online_orders set status = 'cancelled', invoice_status = 'Voided', stock_applied = false
      where sale_invoice_no = p_invoice_no;
  end if;
  return jsonb_build_object('status', 'success');
end $$;

revoke execute on function public.set_sale_status(text, text) from public, anon;
grant execute on function public.set_sale_status(text, text) to authenticated;
