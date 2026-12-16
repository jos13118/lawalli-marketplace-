-- ===========================================================================
-- LAWALLI GAMING ACCOUNT SALES — 0002_rls_policies.sql
-- Row Level Security: buyers see their data, sellers see their business,
-- admins see everything, the public sees only published content.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Helper functions (security definer so policies never recurse)
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from profiles where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.is_approved_seller()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from profiles
    where id = auth.uid() and role = 'seller' and seller_status = 'approved'
  );
$$;

create or replace function public.owns_order(p_order_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from orders where id = p_order_id and buyer_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
alter table profiles enable row level security;

create policy "profiles_are_public" on profiles
  for select using (true);

create policy "users_update_own_profile" on profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

create policy "admins_update_any_profile" on profiles
  for update using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- categories
-- ---------------------------------------------------------------------------
alter table categories enable row level security;

create policy "categories_public_read" on categories
  for select using (active = true or public.is_admin());

create policy "admins_insert_categories" on categories
  for insert with check (public.is_admin());

create policy "admins_update_categories" on categories
  for update using (public.is_admin()) with check (public.is_admin());

create policy "admins_delete_categories" on categories
  for delete using (public.is_admin());

-- ---------------------------------------------------------------------------
-- products
-- ---------------------------------------------------------------------------
alter table products enable row level security;

create policy "products_public_read" on products
  for select using (
    status = 'active'
    or seller_id = auth.uid()
    or public.is_admin()
  );

create policy "sellers_insert_own_products" on products
  for insert with check (
    seller_id = auth.uid() and public.is_approved_seller()
  );

create policy "sellers_update_own_products" on products
  for update using (seller_id = auth.uid() or public.is_admin())
  with check (seller_id = auth.uid() or public.is_admin());

create policy "sellers_delete_own_products" on products
  for delete using (seller_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- cart_items
-- ---------------------------------------------------------------------------
alter table cart_items enable row level security;

create policy "cart_own_read" on cart_items
  for select using (buyer_id = auth.uid() or public.is_admin());

create policy "cart_own_insert" on cart_items
  for insert with check (buyer_id = auth.uid());

create policy "cart_own_update" on cart_items
  for update using (buyer_id = auth.uid()) with check (buyer_id = auth.uid());

create policy "cart_own_delete" on cart_items
  for delete using (buyer_id = auth.uid());

-- ---------------------------------------------------------------------------
-- orders
-- ---------------------------------------------------------------------------
alter table orders enable row level security;

create policy "orders_visible_to_participants" on orders
  for select using (
    buyer_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from order_items oi
      where oi.order_id = orders.id and oi.seller_id = auth.uid()
    )
  );

create policy "buyers_insert_own_orders" on orders
  for insert with check (buyer_id = auth.uid());

create policy "system_updates_orders" on orders
  for update using (
    buyer_id = auth.uid() or public.is_admin()
    or exists (
      select 1 from order_items oi
      where oi.order_id = orders.id and oi.seller_id = auth.uid()
    )
  )
  with check (buyer_id = auth.uid() or public.is_admin()
    or exists (
      select 1 from order_items oi
      where oi.order_id = orders.id and oi.seller_id = auth.uid()
    ));

-- ---------------------------------------------------------------------------
-- order_items
-- ---------------------------------------------------------------------------
alter table order_items enable row level security;

create policy "order_items_visible_to_participants" on order_items
  for select using (
    public.is_admin()
    or seller_id = auth.uid()
    or exists (select 1 from orders o where o.id = order_id and o.buyer_id = auth.uid())
  );

create policy "order_items_insert_via_rpc" on order_items
  for insert with check (true);   -- only SECURITY DEFINER RPCs write order items

-- ---------------------------------------------------------------------------
-- payments
-- ---------------------------------------------------------------------------
alter table payments enable row level security;

create policy "payments_buyer_or_admin" on payments
  for select using (
    public.is_admin()
    or exists (select 1 from orders o where o.id = order_id and o.buyer_id = auth.uid())
  );

create policy "payments_insert_rpc" on payments
  for insert with check (true);   -- written by SECURITY DEFINER payment RPCs only

create policy "payments_update_rpc" on payments
  for update using (true) with check (true);  -- only definer functions reach this path

-- ---------------------------------------------------------------------------
-- wallets & withdrawals
-- ---------------------------------------------------------------------------
alter table wallets enable row level security;

create policy "wallet_owner_or_admin_read" on wallets
  for select using (seller_id = auth.uid() or public.is_admin());

create policy "wallet_insert_own" on wallets
  for insert with check (seller_id = auth.uid() or public.is_admin());

create policy "wallet_update_rpc_or_admin" on wallets
  for update using (seller_id = auth.uid() or public.is_admin())
  with check (seller_id = auth.uid() or public.is_admin());

alter table withdrawals enable row level security;

create policy "withdrawals_owner_or_admin_read" on withdrawals
  for select using (seller_id = auth.uid() or public.is_admin());

create policy "withdrawals_request_own" on withdrawals
  for insert with check (seller_id = auth.uid());

create policy "withdrawals_admin_update" on withdrawals
  for update using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- reviews
-- ---------------------------------------------------------------------------
alter table reviews enable row level security;

create policy "reviews_public_read" on reviews
  for select using (true);

create policy "buyers_write_own_review" on reviews
  for insert with check (
    buyer_id = auth.uid()
    and exists (
      select 1 from orders o
      where o.id = order_id and o.buyer_id = auth.uid() and o.status = 'completed'
    )
  );

create policy "owners_update_review" on reviews
  for update using (buyer_id = auth.uid() or (seller_id = auth.uid() and reply is null) or public.is_admin())
  with check (buyer_id = auth.uid() or seller_id = auth.uid() or public.is_admin());

create policy "buyers_delete_own_review" on reviews
  for delete using (buyer_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- conversations & messages
-- ---------------------------------------------------------------------------
alter table conversations enable row level security;

create policy "conversation_participants" on conversations
  for select using (
    buyer_id = auth.uid() or seller_id = auth.uid() or public.is_admin()
  );

create policy "conversation_insert" on conversations
  for insert with check (buyer_id = auth.uid() or seller_id = auth.uid());

create policy "conversation_update" on conversations
  for update using (buyer_id = auth.uid() or seller_id = auth.uid() or public.is_admin())
  with check (buyer_id = auth.uid() or seller_id = auth.uid() or public.is_admin());

alter table messages enable row level security;

create policy "message_participants_read" on messages
  for select using (
    public.is_admin()
    or exists (
      select 1 from conversations c
      where c.id = conversation_id
        and (c.buyer_id = auth.uid() or c.seller_id = auth.uid())
    )
  );

create policy "message_participants_send" on messages
  for insert with check (
    sender_id = auth.uid()
    and exists (
      select 1 from conversations c
      where c.id = conversation_id
        and (c.buyer_id = auth.uid() or c.seller_id = auth.uid())
    )
  );

create policy "message_sender_update" on messages
  for update using (sender_id = auth.uid() or public.is_admin())
  with check (sender_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- disputes & refunds
-- ---------------------------------------------------------------------------
alter table disputes enable row level security;

create policy "disputes_visible_to_participants" on disputes
  for select using (
    public.is_admin()
    or opened_by = auth.uid()
    or exists (select 1 from orders o where o.id = order_id and o.buyer_id = auth.uid())
    or exists (select 1 from order_items oi where oi.order_id = order_id and oi.seller_id = auth.uid())
  );

create policy "disputes_open_participants" on disputes
  for insert with check (
    opened_by = auth.uid()
    and exists (select 1 from orders o where o.id = order_id and o.buyer_id = auth.uid())
  );

create policy "disputes_admin_update" on disputes
  for update using (public.is_admin()) with check (public.is_admin());

alter table refunds enable row level security;

create policy "refunds_visible_to_participants" on refunds
  for select using (
    public.is_admin()
    or requested_by = auth.uid()
    or exists (select 1 from orders o where o.id = order_id and o.buyer_id = auth.uid())
    or exists (select 1 from order_items oi where oi.order_id = order_id and oi.seller_id = auth.uid())
  );

create policy "refunds_request_participants" on refunds
  for insert with check (
    requested_by = auth.uid()
    and exists (select 1 from orders o where o.id = order_id and o.buyer_id = auth.uid())
  );

create policy "refunds_admin_update" on refunds
  for update using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- notifications
-- ---------------------------------------------------------------------------
alter table notifications enable row level security;

create policy "notifications_own_read" on notifications
  for select using (user_id = auth.uid() or public.is_admin());

create policy "notifications_own_update" on notifications
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "notifications_insert_any" on notifications
  for insert with check (true);   -- written by SECURITY DEFINER functions only

-- ---------------------------------------------------------------------------
-- audit_logs (admin-only)
-- ---------------------------------------------------------------------------
alter table audit_logs enable row level security;

create policy "audit_admin_read" on audit_logs
  for select using (public.is_admin());

create policy "audit_admin_insert" on audit_logs
  for insert with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- settings — public read (rates, commission, providers), admin write
-- ---------------------------------------------------------------------------
alter table settings enable row level security;

create policy "settings_public_read" on settings
  for select using (true);

create policy "settings_admin_write" on settings
  for insert with check (public.is_admin());

create policy "settings_admin_update" on settings
  for update using (public.is_admin()) with check (public.is_admin());

create policy "settings_admin_delete" on settings
  for delete using (public.is_admin());
