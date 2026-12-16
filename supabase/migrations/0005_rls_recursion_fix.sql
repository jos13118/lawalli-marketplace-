-- ===========================================================================
-- LAWALLI GAMING ACCOUNT SALES — 0005_rls_recursion_fix.sql
-- The orders and order_items SELECT policies subqueried each other, which
-- makes Postgres detect infinite recursion (42P17) as soon as an embed joins
-- the two tables (e.g. admin overview: orders?select=*,order_items(*)).
-- Both directions now go through SECURITY DEFINER helpers, which read the
-- underlying table as the owner and therefore never re-enter RLS.
-- ===========================================================================

create or replace function public.is_order_seller(p_order_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from order_items
    where order_id = p_order_id and seller_id = auth.uid()
  );
$$;

revoke execute on function public.is_order_seller(uuid) from public;
grant execute on function public.is_order_seller(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- orders: subquery on order_items -> helper
-- ---------------------------------------------------------------------------
drop policy if exists "orders_visible_to_participants" on orders;
create policy "orders_visible_to_participants" on orders
  for select using (
    buyer_id = auth.uid()
    or public.is_admin()
    or public.is_order_seller(orders.id)
  );

drop policy if exists "system_updates_orders" on orders;
create policy "system_updates_orders" on orders
  for update using (
    buyer_id = auth.uid()
    or public.is_admin()
    or public.is_order_seller(orders.id)
  )
  with check (
    buyer_id = auth.uid()
    or public.is_admin()
    or public.is_order_seller(orders.id)
  );

-- ---------------------------------------------------------------------------
-- order_items: subquery on orders -> existing owns_order() helper
-- ---------------------------------------------------------------------------
drop policy if exists "order_items_visible_to_participants" on order_items;
create policy "order_items_visible_to_participants" on order_items
  for select using (
    public.is_admin()
    or seller_id = auth.uid()
    or public.owns_order(order_items.order_id)
  );
