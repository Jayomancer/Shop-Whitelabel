-- Sell-for-me requests: visitors ask the shop to sell an item. Only adds new things.
begin;

create table if not exists public.sell_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 80),
  phone text not null default '' check (char_length(phone) <= 30),
  facebook text not null default '' check (char_length(facebook) <= 200),
  item_name text not null check (char_length(item_name) between 2 and 120),
  condition text not null default '' check (char_length(condition) <= 60),
  details text not null default '' check (char_length(details) <= 1000),
  asking numeric not null check (asking > 0 and asking <= 10000000),
  photos text[] not null default '{}' check (cardinality(photos) <= 3),
  status text not null default 'new' check (status in ('new', 'contacted', 'accepted', 'declined')),
  admin_note text not null default '' check (char_length(admin_note) <= 1000)
);
create index if not exists sell_requests_status_created on public.sell_requests (status, created_at desc);

-- Visitors cannot read or write the table; they only call the function below.
alter table public.sell_requests enable row level security;
revoke all on public.sell_requests from anon, authenticated;
grant all on public.sell_requests to service_role;
grant select, insert, update, delete on public.sell_requests to authenticated;
drop policy if exists staff_all on public.sell_requests;
create policy staff_all on public.sell_requests for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

create or replace function public.submit_sell_request(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_item text := btrim(coalesce(p ->> 'item', ''));
  v_phone text := btrim(coalesce(p ->> 'phone', ''));
  v_facebook text := btrim(coalesce(p ->> 'facebook', ''));
  v_condition text := btrim(coalesce(p ->> 'condition', ''));
  v_details text := btrim(coalesce(p ->> 'details', ''));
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
  if char_length(v_phone) > 30 or char_length(v_facebook) > 200 or char_length(v_condition) > 60 or char_length(v_details) > 1000 then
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

  insert into public.sell_requests (name, phone, facebook, item_name, condition, details, asking, photos)
  values (v_name, v_phone, v_facebook, v_item, v_condition, v_details, v_asking, v_photos);
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.submit_sell_request(jsonb) from public;
grant execute on function public.submit_sell_request(jsonb) to anon, authenticated;

insert into public.app_feature_flags (key, enabled) values ('sellrequests', true), ('liveprice', true)
on conflict (key) do nothing;

commit;

notify pgrst, 'reload schema';

select 'Done. Sell requests are ready.' as result;
