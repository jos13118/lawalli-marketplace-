-- ============================================================================
-- 0013 — Supabase Storage for product images + delivery evidence
--
-- product-images   : public listing screenshots (anyone may view, only the
--                    owner of the upload may modify it)
-- delivery-evidence: PRIVATE proof-of-delivery screenshots. Only the buyer,
--                    the seller of that order and admins can read them; the
--                    app fetches them with short-lived signed URLs.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-images', 'product-images', true, 5242880,
   array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']),
  ('delivery-evidence', 'delivery-evidence', false, 10485760,
   array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do update
  set public            = excluded.public,
      file_size_limit   = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- Helper: can the current user open evidence stored under <order_id>/… ?
-- SECURITY DEFINER so the check does not depend on the caller's RLS view of
-- orders/order_items. Never returns true for anonymous users.
-- ---------------------------------------------------------------------------
create or replace function public.can_access_order_evidence(p_path text)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1
    from orders o
    where o.id::text = split_part(coalesce(p_path, ''), '/', 1)
      and auth.uid() is not null
      and (
        o.buyer_id = auth.uid()
        or public.is_admin_user(auth.uid())
        or exists (
          select 1 from order_items oi
          where oi.order_id = o.id and oi.seller_id = auth.uid()
        )
      )
  );
$$;

revoke execute on function public.can_access_order_evidence(text) from public;
grant execute on function public.can_access_order_evidence(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Policies (created only if missing so re-running is safe)
-- ---------------------------------------------------------------------------
do $$
begin
  -- ---------- product-images ----------
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'product images are publicly viewable'
  ) then
    create policy "product images are publicly viewable"
      on storage.objects for select
      using (bucket_id = 'product-images');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'users upload their own product images'
  ) then
    create policy "users upload their own product images"
      on storage.objects for insert to authenticated
      with check (bucket_id = 'product-images' and owner = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'users manage their own product images'
  ) then
    create policy "users manage their own product images"
      on storage.objects for update to authenticated
      using (bucket_id = 'product-images' and owner = auth.uid())
      with check (bucket_id = 'product-images' and owner = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'users delete their own product images'
  ) then
    create policy "users delete their own product images"
      on storage.objects for delete to authenticated
      using (bucket_id = 'product-images' and owner = auth.uid());
  end if;

  -- ---------- delivery-evidence (private) ----------
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'order parties read delivery evidence'
  ) then
    create policy "order parties read delivery evidence"
      on storage.objects for select to authenticated
      using (bucket_id = 'delivery-evidence'
             and public.can_access_order_evidence(name));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'sellers upload delivery evidence'
  ) then
    create policy "sellers upload delivery evidence"
      on storage.objects for insert to authenticated
      with check (bucket_id = 'delivery-evidence'
                  and owner = auth.uid()
                  and public.can_access_order_evidence(name));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'evidence uploaders may fix their own files'
  ) then
    create policy "evidence uploaders may fix their own files"
      on storage.objects for update to authenticated
      using (bucket_id = 'delivery-evidence' and owner = auth.uid())
      with check (bucket_id = 'delivery-evidence' and owner = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'evidence uploaders may remove their own files'
  ) then
    create policy "evidence uploaders may remove their own files"
      on storage.objects for delete to authenticated
      using (bucket_id = 'delivery-evidence' and owner = auth.uid());
  end if;
end $$;

-- audit trail
insert into audit_logs (admin_id, action, entity, entity_id, data)
values (null, 'storage_setup', 'storage', 'product-images,delivery-evidence',
        jsonb_build_object('buckets', 2, 'at', now()));
