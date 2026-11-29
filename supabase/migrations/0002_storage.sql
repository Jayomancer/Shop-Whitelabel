-- Product photos: anyone can view them (public bucket), only staff can add or remove them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('inventory-images', 'inventory-images', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

drop policy if exists inventory_images_staff on storage.objects;
create policy inventory_images_staff on storage.objects for all to authenticated
  using (bucket_id = 'inventory-images' and (select public.is_staff()))
  with check (bucket_id = 'inventory-images' and (select public.is_staff()));
