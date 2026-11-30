-- Sell requests also keep a category, and notice when their inventory item is deleted.
begin;

alter table public.sell_requests add column if not exists category text not null default '' check (char_length(category) <= 60);
-- The item code a request had before that item was deleted from inventory.
alter table public.sell_requests add column if not exists removed_sku text not null default '' check (char_length(removed_sku) <= 100);

create or replace function public.submit_sell_request(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_item text := btrim(coalesce(p ->> 'item', ''));
  v_phone text := btrim(coalesce(p ->> 'phone', ''));
  v_facebook text := btrim(coalesce(p ->> 'facebook', ''));
  v_condition text := btrim(coalesce(p ->> 'condition', ''));
  v_details text := btrim(coalesce(p ->> 'details', ''));
  v_category text := btrim(coalesce(p ->> 'category', ''));
  v_digits text;
  v_asking numeric;
  v_photos text[] := '{}';
  v_photo jsonb;
begin
  -- A missing switch counts as on, as everywhere else.
  if exists (select 1 from public.app_feature_flags where key in ('sellrequests', 'storefront') and enabled = false) then
    raise exception 'We are not taking requests right now.';
  end if;
  -- A hidden box that only automatic form fillers type in.
  if coalesce(p ->> 'honeypot', '') <> '' then raise exception 'Unable to send this request.'; end if;
  v_digits := regexp_replace(v_phone, '[^0-9]', '', 'g');
  if char_length(v_item) not between 2 and 120 then raise exception 'Enter the item you want us to sell.'; end if;
  if char_length(v_name) not between 2 and 80 then raise exception 'Enter your name.'; end if;
  if char_length(v_phone) > 30 or char_length(v_facebook) > 200 or char_length(v_condition) > 60 or char_length(v_details) > 1000 or char_length(v_category) > 60 then
    raise exception 'One of the answers is too long.';
  end if;
  if char_length(v_digits) < 7 and char_length(v_facebook) < 3 then
    raise exception 'Add a phone number or your Facebook name so we can reach you.';
  end if;
  if jsonb_typeof(p -> 'asking') is distinct from 'number' then raise exception 'Enter the price you want for it.'; end if;
  v_asking := round((p ->> 'asking')::numeric, 2);
  if v_asking <= 0 or v_asking > 10000000 then raise exception 'Enter the price you want for it.'; end if;
  if p ? 'photos' then
    if jsonb_typeof(p -> 'photos') <> 'array' or jsonb_array_length(p -> 'photos') > 3 then
      raise exception 'Please use up to 3 photos.';
    end if;
    for v_photo in select e from jsonb_array_elements(p -> 'photos') e loop
      if jsonb_typeof(v_photo) <> 'string' or char_length(v_photo #>> '{}') > 560000
         or (v_photo #>> '{}') !~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+={0,2}$' then
        raise exception 'One of the photos could not be accepted.';
      end if;
      v_photos := v_photos || (v_photo #>> '{}');
    end loop;
  end if;

  -- One at a time, so the limits cannot be passed by sending many at once.
  perform pg_advisory_xact_lock(hashtext('public.sell_requests'));
  -- Sending the same thing again shortly after counts as already received.
  if exists (select 1 from public.sell_requests where name = v_name and item_name = v_item and phone = v_phone
             and facebook = v_facebook and created_at > now() - interval '10 minutes') then
    return jsonb_build_object('ok', true);
  end if;
  if (select count(*) from public.sell_requests where created_at > now() - interval '1 day'
      and ((char_length(v_digits) >= 7 and regexp_replace(phone, '[^0-9]', '', 'g') = v_digits)
        or (v_facebook <> '' and lower(facebook) = lower(v_facebook)))) >= 3 then
    raise exception 'You have sent a few requests already. We will contact you soon.';
  end if;
  -- These two also keep the stored photos from growing without end.
  if (select count(*) from public.sell_requests where created_at > now() - interval '1 hour') >= 20
     or (select count(*) from public.sell_requests where status = 'new') >= 100 then
    raise exception 'We have many requests right now. Please try again later or message us.';
  end if;

  insert into public.sell_requests (name, phone, facebook, item_name, condition, details, asking, photos, category)
  values (v_name, v_phone, v_facebook, v_item, v_condition, v_details, v_asking, v_photos, v_category);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.sell_item_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.sell_requests set removed_sku = moved_sku, moved_sku = '' where moved_sku = old.sku;
  return old;
end $$;
revoke execute on function public.sell_item_deleted() from public, anon, authenticated;
drop trigger if exists sell_item_deleted on public.inventory;
create trigger sell_item_deleted after delete on public.inventory for each row execute function public.sell_item_deleted();

-- Items deleted before this update.
update public.sell_requests r set removed_sku = r.moved_sku, moved_sku = ''
where r.moved_sku <> '' and not exists (select 1 from public.inventory i where i.sku = r.moved_sku);

commit;

notify pgrst, 'reload schema';

select 'Done. Sell requests keep a category and notice deleted items.' as result;
