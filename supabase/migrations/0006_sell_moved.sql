-- Remembers which inventory item an accepted sell request became. Only adds a column.
alter table public.sell_requests add column if not exists moved_sku text not null default '' check (char_length(moved_sku) <= 100);

notify pgrst, 'reload schema';

select 'Done. Accepted requests can be moved to inventory.' as result;
