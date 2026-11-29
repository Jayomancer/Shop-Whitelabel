-- Offer a Trade (EXPERIMENTAL). Run once in Supabase > SQL Editor.
-- Customers never write to the database directly: /api/submit-trade does it with the server key.
-- Only signed-in staff can read or change offers.

create table if not exists public.trade_offers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  sku text not null,
  item_name text,
  item_price numeric default 0,
  name text not null check (char_length(name) between 2 and 80),
  phone text default '' check (char_length(phone) <= 30),
  facebook text default '' check (char_length(facebook) <= 200),
  offer text not null check (char_length(offer) between 5 and 1000),
  offer_value numeric default 0,
  images text[] not null default '{}' check (cardinality(images) <= 3),
  status text not null default 'new' check (status in ('new','contacted','accepted','declined','archived')),
  admin_note text default '' check (char_length(admin_note) <= 1000)
);
create index if not exists trade_offers_status_created on public.trade_offers (status, created_at desc);

alter table public.trade_offers enable row level security;
drop policy if exists "staff read trade offers" on public.trade_offers;
drop policy if exists "staff update trade offers" on public.trade_offers;
drop policy if exists "staff delete trade offers" on public.trade_offers;
create policy "staff read trade offers"   on public.trade_offers for select to authenticated using (true);
create policy "staff update trade offers" on public.trade_offers for update to authenticated using (true) with check (true);
create policy "staff delete trade offers" on public.trade_offers for delete to authenticated using (true);
-- no insert policy on purpose: only the server key (which bypasses RLS) can add rows.

-- Private picture bucket: JPEG only, 450 KB each.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trade-offers', 'trade-offers', false, 460800, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 460800, allowed_mime_types = array['image/jpeg'];

drop policy if exists "staff read trade photos" on storage.objects;
drop policy if exists "staff delete trade photos" on storage.objects;
create policy "staff read trade photos"   on storage.objects for select to authenticated using (bucket_id = 'trade-offers');
create policy "staff delete trade photos" on storage.objects for delete to authenticated using (bucket_id = 'trade-offers');
