-- ===========================================================================
-- LAWALLI GAMING ACCOUNT SALES — 0003_functions_triggers.sql
-- Business logic: commissions, escrow-style earnings release, payments,
-- withdrawals, disputes, ratings, notifications.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.get_setting(p_key text)
returns jsonb language sql stable security definer set search_path = public as $$
  select value from settings where key = p_key;
$$;

-- Platform commission rate in percent (default 10, administrator-configurable)
create or replace function public.get_commission_rate()
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(
    (select (value #>> '{}')::numeric from settings where key = 'commission_rate'),
    10
  );
$$;

create or replace function public.calculate_commission(p_amount numeric)
returns numeric language sql stable as $$
  select round(p_amount * public.get_commission_rate() / 100.0, 2);
$$;

create or replace function public.new_reference(p_prefix text default 'LWL')
returns text language sql as $$
  select p_prefix || '-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
$$;

create or replace function public.is_admin_user(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = p_user and role = 'admin');
$$;

-- ---------------------------------------------------------------------------
-- New user -> profile
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_role user_role := 'buyer';
  v_username text;
begin
  if new.raw_user_meta_data ->> 'role' = 'seller' then
    v_role := 'seller';
  elsif new.raw_user_meta_data ->> 'role' = 'admin' then
    -- Bootstrap safety: an "admin" signup only succeeds while the platform has
    -- no accounts at all (first owner). Afterwards it silently becomes a buyer,
    -- so nobody can self-promote to administrator.
    if not exists (select 1 from profiles limit 1) then
      v_role := 'admin';
    end if;
  end if;

  v_username := coalesce(nullif(new.raw_user_meta_data ->> 'username', ''), split_part(new.email, '@', 1));
  v_username := regexp_replace(lower(v_username), '[^a-z0-9_]', '', 'g');
  if char_length(v_username) < 3 then
    v_username := 'player_' || substr(new.id::text, 1, 8);
  end if;

  -- ensure uniqueness
  while exists (select 1 from profiles where lower(username) = v_username) loop
    v_username := v_username || floor(random() * 90 + 10)::text;
  end loop;

  insert into profiles (id, role, username, display_name, country, currency, locale, seller_status, seller_applied_at)
  values (
    new.id,
    v_role,
    v_username,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), v_username),
    nullif(new.raw_user_meta_data ->> 'country', ''),
    coalesce(nullif(new.raw_user_meta_data ->> 'currency', ''), 'USD'),
    coalesce(nullif(new.raw_user_meta_data ->> 'locale', ''), 'en'),
    case when v_role = 'seller' then 'pending'::seller_status else 'none'::seller_status end,
    case when v_role = 'seller' then now() else null end
  );

  insert into wallets (seller_id) values (new.id) on conflict do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
drop trigger if exists profiles_updated_at on profiles;
create trigger profiles_updated_at before update on profiles
  for each row execute function public.set_updated_at();

drop trigger if exists products_updated_at on products;
create trigger products_updated_at before update on products
  for each row execute function public.set_updated_at();

drop trigger if exists orders_updated_at on orders;
create trigger orders_updated_at before update on orders
  for each row execute function public.set_updated_at();

drop trigger if exists payments_updated_at on payments;
create trigger payments_updated_at before update on payments
  for each row execute function public.set_updated_at();

drop trigger if exists wallets_updated_at on wallets;
create trigger wallets_updated_at before update on wallets
  for each row execute function public.set_updated_at();

drop trigger if exists reviews_updated_at on reviews;
create trigger reviews_updated_at before update on reviews
  for each row execute function public.set_updated_at();

drop trigger if exists disputes_updated_at on disputes;
create trigger disputes_updated_at before update on disputes
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Product slug generation
-- ---------------------------------------------------------------------------
create or replace function public.generate_product_slug()
returns trigger language plpgsql as $$
declare
  base text;
  candidate text;
  n integer := 0;
begin
  base := regexp_replace(lower(coalesce(new.slug, new.title)), '[^a-z0-9]+', '-', 'g');
  base := trim(both '-' from base);
  if char_length(base) < 3 then base := 'listing'; end if;
  base := left(base, 60);

  candidate := base;
  while exists (select 1 from products where slug = candidate) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  new.slug := candidate;
  return new;
end;
$$;

drop trigger if exists products_slug on products;
create trigger products_slug before insert on products
  for each row execute function public.generate_product_slug();

-- ---------------------------------------------------------------------------
-- Ratings maintenance (products, sellers)
-- ---------------------------------------------------------------------------
create or replace function public.sync_rating_stats()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update products p set
    rating_avg = coalesce(r.avg, 0),
    rating_count = coalesce(r.cnt, 0)
  from (
    select product_id, round(avg(rating)::numeric, 2) as avg, count(*) as cnt
    from reviews where product_id is not null group by product_id
  ) r
  where p.id = r.product_id and p.id = new.product_id;

  update profiles f set
    rating_avg = coalesce(r.avg, 0),
    rating_count = coalesce(r.cnt, 0)
  from (
    select seller_id, round(avg(rating)::numeric, 2) as avg, count(*) as cnt
    from reviews where seller_id = new.seller_id group by seller_id
  ) r
  where f.id = r.seller_id and f.id = new.seller_id;

  return null;
end;
$$;

drop trigger if exists reviews_sync_stats on reviews;
create trigger reviews_sync_stats after insert or update or delete on reviews
  for each row execute function public.sync_rating_stats();

-- ---------------------------------------------------------------------------
-- Wallet creation for sellers
-- ---------------------------------------------------------------------------
create or replace function public.ensure_wallet()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into wallets (seller_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists profiles_ensure_wallet on profiles;
create trigger profiles_ensure_wallet after insert on profiles
  for each row execute function public.ensure_wallet();

-- ---------------------------------------------------------------------------
-- Protect privileged profile fields from self-service escalation
-- ---------------------------------------------------------------------------
create or replace function public.protect_profile_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin_user(auth.uid()) then
    return new;
  end if;

  if new.id <> auth.uid() then
    raise exception 'Not allowed';
  end if;

  -- a user may apply to become a seller, but never grant themselves the role/status
  if tg_op = 'UPDATE' then
    if new.role <> old.role then
      new.role := old.role;
    end if;
    if new.seller_status <> old.seller_status then
      if new.seller_status = 'pending' and old.seller_status in ('none', 'rejected') then
        new.seller_applied_at := now();   -- application allowed
      else
        new.seller_status := old.seller_status;
      end if;
    end if;
    if new.is_verified <> old.is_verified then
      new.is_verified := old.is_verified;
    end if;
    if new.rating_avg <> old.rating_avg or new.rating_count <> old.rating_count
       or new.total_sales <> old.total_sales then
      new.rating_avg := old.rating_avg;
      new.rating_count := old.rating_count;
      new.total_sales := old.total_sales;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists protect_profile on profiles;
create trigger protect_profile before update on profiles
  for each row execute function public.protect_profile_update();

-- ---------------------------------------------------------------------------
-- Public product view counter (rate-limited by design: +1 per call)
-- ---------------------------------------------------------------------------
create or replace function public.record_product_view(p_product_id uuid)
returns void language sql security definer set search_path = public as $$
  update products set views = views + 1 where id = p_product_id and status = 'active';
$$;

-- ---------------------------------------------------------------------------
-- ORDERS: create from cart (atomic)
-- ---------------------------------------------------------------------------
create or replace function public.create_order_from_cart(
  p_payment_provider text default null,
  p_currency text default 'USD',
  p_buyer_note text default null
)
returns table (order_id uuid, order_reference text)
language plpgsql security definer set search_path = public as $$
declare
  v_buyer uuid := auth.uid();
  v_rate numeric;
  v_subtotal numeric := 0;
  v_commission numeric;
  v_order orders%rowtype;
  v_item record;
  v_cart_count integer;
begin
  if v_buyer is null then
    raise exception 'Authentication required';
  end if;

  select count(*) into v_cart_count from cart_items where buyer_id = v_buyer;
  if v_cart_count = 0 then
    raise exception 'Your cart is empty';
  end if;

  v_rate := public.get_commission_rate();

  -- lock cart rows
  for v_item in
    select ci.product_id, ci.quantity, p.title, p.images, p.price_usd, p.quantity as stock,
           p.seller_id, p.status
    from cart_items ci
    join products p on p.id = ci.product_id
    where ci.buyer_id = v_buyer
    order by ci.created_at
    for update of ci
  loop
    if v_item.status <> 'active' then
      raise exception 'Product "%" is no longer available', v_item.title;
    end if;
    if v_item.stock < v_item.quantity then
      raise exception 'Not enough stock for "%"', v_item.title;
    end if;
    v_subtotal := v_subtotal + (v_item.price_usd * v_item.quantity);
  end loop;

  if v_subtotal <= 0 then
    raise exception 'Cart total must be greater than zero';
  end if;

  v_commission := round(v_subtotal * v_rate / 100.0, 2);

  insert into orders (
    reference, buyer_id, status, subtotal_usd, commission_rate, commission_usd,
    payment_fees_usd, total_usd, currency, amount_local, payment_provider, buyer_note
  ) values (
    public.new_reference('LWL'), v_buyer, 'pending_payment', v_subtotal, v_rate, v_commission,
    0, v_subtotal, upper(p_currency), null, p_payment_provider, left(coalesce(p_buyer_note, ''), 2000)
  )
  returning * into v_order;

  for v_item in
    select ci.product_id, ci.quantity, p.title, p.images, p.price_usd, p.seller_id
    from cart_items ci
    join products p on p.id = ci.product_id
    where ci.buyer_id = v_buyer
    order by ci.created_at
  loop
    insert into order_items (
      order_id, product_id, seller_id, title_snapshot, image_snapshot,
      price_usd, quantity, commission_rate, commission_usd, seller_earnings_usd
    ) values (
      v_order.id, v_item.product_id, v_item.seller_id, v_item.title,
      case when jsonb_array_length(v_item.images) > 0 then v_item.images ->> 0 else null end,
      v_item.price_usd, v_item.quantity, v_rate,
      round(v_item.price_usd * v_item.quantity * v_rate / 100.0, 2),
      round(v_item.price_usd * v_item.quantity * (100 - v_rate) / 100.0, 2)
    );

    update products set
      quantity = quantity - v_item.quantity,
      status = case when quantity - v_item.quantity <= 0 then 'sold_out'::product_status else status end
    where id = v_item.product_id;
  end loop;

  delete from cart_items where buyer_id = v_buyer;

  -- record a pending payment shell (verification happens server-to-server)
  insert into payments (order_id, provider, amount_usd, currency, status)
  values (v_order.id, coalesce(p_payment_provider, 'manual'), v_subtotal, upper(p_currency), 'pending');

  insert into notifications (user_id, type, title, body, link)
  values (v_buyer, 'order_created', 'Order ' || v_order.reference || ' created',
          'Complete payment to confirm your order.', '/orders/' || v_order.id);

  return query select v_order.id, v_order.reference;
end;
$$;

-- ---------------------------------------------------------------------------
-- PAYMENTS: mark verified (called by edge functions / service role only)
-- ---------------------------------------------------------------------------
create or replace function public.verify_order_payment(
  p_order_id uuid,
  p_provider text,
  p_provider_reference text,
  p_amount_usd numeric,
  p_method text default null,
  p_raw jsonb default '{}'::jsonb
)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_order orders%rowtype;
  v_payment payments%rowtype;
  v_item record;
begin
  select * into v_order from orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found';
  end if;

  -- already verified: idempotent no-op
  if v_order.status in ('paid', 'in_delivery', 'delivered', 'completed') then
    return true;
  end if;

  if v_order.status in ('cancelled', 'refunded') then
    raise exception 'Order is not payable';
  end if;

  -- amount must match exactly what the platform expects
  if p_amount_usd is null or abs(p_amount_usd - v_order.total_usd) > 0.01 then
    raise exception 'Payment amount mismatch';
  end if;

  select * into v_payment from payments
  where order_id = p_order_id and status = 'pending'
  order by created_at desc limit 1 for update;

  if found then
    update payments set
      provider = p_provider,
      provider_reference = p_provider_reference,
      status = 'verified',
      method = coalesce(p_method, method),
      amount_usd = p_amount_usd,
      raw = p_raw,
      verified_at = now()
    where id = v_payment.id;
  else
    insert into payments (order_id, provider, provider_reference, amount_usd, currency, status, method, raw, verified_at)
    values (p_order_id, p_provider, p_provider_reference, p_amount_usd, v_order.currency, 'verified', p_method, p_raw, now());
  end if;

  update orders set
    status = 'paid',
    payment_provider = p_provider,
    payment_reference = p_provider_reference,
    paid_at = now()
  where id = p_order_id;

  -- move seller earnings into PENDING (released only after delivery completion)
  for v_item in
    select id, seller_id, seller_earnings_usd from order_items where order_id = p_order_id
  loop
    insert into wallets (seller_id, pending_usd) values (v_item.seller_id, v_item.seller_earnings_usd)
    on conflict (seller_id) do update set pending_usd = wallets.pending_usd + excluded.pending_usd;
  end loop;

  insert into notifications (user_id, type, title, body, link)
  select seller_id, 'payment_received', 'Payment received for ' || title_snapshot,
         'Order ' || v_order.reference || ' is paid. Deliver the item to release earnings.',
         '/seller/orders'
  from order_items where order_id = p_order_id;

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- SELLER: mark item delivered with evidence (credentials handed over securely)
-- ---------------------------------------------------------------------------
create or replace function public.mark_item_delivered(
  p_order_id uuid,
  p_evidence jsonb default '[]'::jsonb
)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_item record;
  v_order orders%rowtype;
begin
  select * into v_order from orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;

  if v_order.status not in ('paid', 'in_delivery') then
    raise exception 'Order is not awaiting delivery';
  end if;

  for v_item in
    select * from order_items
    where order_id = p_order_id and seller_id = auth.uid()
    for update
  loop
    update order_items set
      delivery_status = 'delivered',
      delivery_evidence = p_evidence,
      delivered_at = now()
    where id = v_item.id;
  end loop;

  update orders set status = 'in_delivery' where id = p_order_id and status = 'paid';

  insert into notifications (user_id, type, title, body, link)
  values (v_order.buyer_id, 'delivery', 'Your order ' || v_order.reference || ' has been delivered',
          'Review the delivery and confirm to release payment to the seller.', '/orders/' || p_order_id);

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- BUYER/ADMIN: confirm receipt -> release seller earnings (escrow release)
-- ---------------------------------------------------------------------------
create or replace function public.complete_order(p_order_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_order orders%rowtype;
  v_item record;
  v_is_admin boolean := public.is_admin_user(auth.uid());
begin
  select * into v_order from orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;

  if not (v_order.buyer_id = auth.uid() or v_is_admin) then
    raise exception 'Not allowed';
  end if;

  if v_order.status = 'completed' then return true; end if;

  if v_order.status not in ('paid', 'in_delivery', 'delivered') then
    raise exception 'Order cannot be completed from its current state';
  end if;

  update order_items set delivery_status = 'completed', completed_at = now()
  where order_id = p_order_id and delivery_status in ('awaiting_delivery', 'delivered');

  for v_item in
    select id, seller_id, product_id, quantity, seller_earnings_usd from order_items where order_id = p_order_id
  loop
    -- release escrow: pending -> available
    update wallets set
      pending_usd = greatest(pending_usd - v_item.seller_earnings_usd, 0),
      available_usd = available_usd + v_item.seller_earnings_usd,
      lifetime_earned_usd = lifetime_earned_usd + v_item.seller_earnings_usd
    where seller_id = v_item.seller_id;

    update profiles set total_sales = total_sales + 1 where id = v_item.seller_id;

    if v_item.product_id is not null then
      update products set sales_count = sales_count + v_item.quantity where id = v_item.product_id;
    end if;

    insert into notifications (user_id, type, title, body, link)
    values (v_item.seller_id, 'earnings_released',
            'Earnings released: $' || v_item.seller_earnings_usd::text,
            'Funds from order ' || v_order.reference || ' are now available to withdraw.', '/seller/earnings');
  end loop;

  update orders set status = 'completed', completed_at = now() where id = p_order_id;

  insert into notifications (user_id, type, title, body, link)
  values (v_order.buyer_id, 'order_completed', 'Order ' || v_order.reference || ' completed',
          'Thanks for trading on Lawalli. Leave a review for your seller.', '/orders/' || p_order_id);

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- CANCEL / REFUND
-- ---------------------------------------------------------------------------
create or replace function public.cancel_order(p_order_id uuid, p_reason text default '')
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_order orders%rowtype;
  v_item record;
  v_is_admin boolean := public.is_admin_user(auth.uid());
begin
  select * into v_order from orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if not (v_order.buyer_id = auth.uid() or v_is_admin) then raise exception 'Not allowed'; end if;

  if v_order.status not in ('pending_payment', 'payment_processing') then
    raise exception 'Only unpaid orders can be cancelled automatically';
  end if;

  -- restore stock
  for v_item in select product_id, quantity from order_items where order_id = p_order_id loop
    if v_item.product_id is not null then
      update products set
        quantity = quantity + v_item.quantity,
        status = case when status = 'sold_out' then 'active'::product_status else status end
      where id = v_item.product_id;
    end if;
  end loop;

  update orders set status = 'cancelled', cancelled_at = now() where id = p_order_id;

  insert into notifications (user_id, type, title, body, link)
  select seller_id, 'order_cancelled', 'Order ' || v_order.reference || ' was cancelled',
         coalesce(nullif(p_reason, ''), 'Payment was not completed.'), '/seller/orders'
  from order_items where order_id = p_order_id;

  return true;
end;
$$;

create or replace function public.process_refund(
  p_refund_id uuid,
  p_action text,             -- 'approve' | 'reject'
  p_note text default ''
)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_refund refunds%rowtype;
  v_order orders%rowtype;
  v_item record;
  v_release numeric;
begin
  if not public.is_admin_user(auth.uid()) then
    raise exception 'Admin only';
  end if;

  select * into v_refund from refunds where id = p_refund_id for update;
  if not found then raise exception 'Refund not found'; end if;
  if v_refund.status <> 'pending' then raise exception 'Refund already processed'; end if;

  select * into v_order from orders where id = v_refund.order_id for update;

  if p_action = 'reject' then
    update refunds set status = 'rejected', processed_by = auth.uid(), processed_at = now() where id = p_refund_id;
    return true;
  end if;

  update refunds set status = 'completed', processed_by = auth.uid(), processed_at = now() where id = p_refund_id;

  -- claw back earnings if they were already released, otherwise from pending
  for v_item in
    select id, seller_id, seller_earnings_usd from order_items
    where order_id = v_refund.order_id
      and (v_refund.order_item_id is null or id = v_refund.order_item_id)
  loop
    select case
      when wallets.available_usd >= v_item.seller_earnings_usd then 'available'::text
      else 'pending'::text
    end into v_release from wallets where seller_id = v_item.seller_id;

    if v_release = 'available' then
      update wallets set
        available_usd = available_usd - v_item.seller_earnings_usd,
        lifetime_earned_usd = greatest(lifetime_earned_usd - v_item.seller_earnings_usd, 0)
      where seller_id = v_item.seller_id;
    else
      update wallets set pending_usd = greatest(pending_usd - v_item.seller_earnings_usd, 0)
      where seller_id = v_item.seller_id;
    end if;

    insert into notifications (user_id, type, title, body, link)
    values (v_item.seller_id, 'refund_processed', 'A refund was issued for order ' || v_order.reference,
            '$' || v_item.seller_earnings_usd::text || ' was reclaimed. ' || p_note, '/seller/earnings');
  end loop;

  if v_refund.order_item_id is null then
    update orders set status = 'refunded' where id = v_refund.order_id;
    update order_items set delivery_status = 'refunded' where order_id = v_refund.order_id;
  else
    update order_items set delivery_status = 'refunded' where id = v_refund.order_item_id;
  end if;

  insert into notifications (user_id, type, title, body, link)
  values (v_order.buyer_id, 'refund_completed', 'Refund completed for order ' || v_order.reference,
          '$' || v_refund.amount_usd::text || ' will be returned via your original payment method.',
          '/orders/' || v_order.id);

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- DISPUTES
-- ---------------------------------------------------------------------------
create or replace function public.open_dispute(
  p_order_id uuid,
  p_reason text,
  p_description text default '',
  p_evidence jsonb default '[]'::jsonb
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_order orders%rowtype;
  v_id uuid;
begin
  select * into v_order from orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;

  if not exists (
    select 1 from order_items oi
    where oi.order_id = p_order_id
      and (oi.seller_id = auth.uid() or v_order.buyer_id = auth.uid())
  ) and not public.is_admin_user(auth.uid()) then
    raise exception 'Not allowed';
  end if;

  if v_order.status not in ('paid', 'in_delivery', 'delivered', 'completed') then
    raise exception 'This order cannot be disputed';
  end if;

  insert into disputes (order_id, opened_by, reason, description, evidence)
  values (p_order_id, auth.uid(), left(p_reason, 200), left(p_description, 4000), p_evidence)
  returning id into v_id;

  update orders set status = 'disputed', dispute_open = true where id = p_order_id;

  insert into notifications (user_id, type, title, body, link)
  select role_id, 'dispute_opened', 'Dispute opened for order ' || v_order.reference,
         p_reason, '/admin/disputes'
  from (select id as role_id from profiles where role = 'admin') admins;

  return v_id;
end;
$$;

create or replace function public.resolve_dispute(
  p_dispute_id uuid,
  p_outcome text,          -- 'refund' | 'release' | 'close'
  p_note text default ''
)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_dispute disputes%rowtype;
  v_refund_id uuid;
begin
  if not public.is_admin_user(auth.uid()) then
    raise exception 'Admin only';
  end if;

  select * into v_dispute from disputes where id = p_dispute_id for update;
  if not found then raise exception 'Dispute not found'; end if;
  if v_dispute.status not in ('open', 'under_review') then
    raise exception 'Dispute already resolved';
  end if;

  if p_outcome = 'refund' then
    insert into refunds (order_id, order_item_id, amount_usd, reason, requested_by)
    select order_id, order_item_id, total_usd, coalesce(nullif(p_note, ''), reason), auth.uid()
    from orders where id = v_dispute.order_id
    returning id into v_refund_id;

    perform public.process_refund(v_refund_id, 'approve', p_note);

    update disputes set status = 'resolved_refund', resolution_note = p_note,
           resolved_by = auth.uid(), resolved_at = now() where id = p_dispute_id;
  elsif p_outcome = 'release' then
    perform public.complete_order(v_dispute.order_id);
    update disputes set status = 'resolved_release', resolution_note = p_note,
           resolved_by = auth.uid(), resolved_at = now() where id = p_dispute_id;
  else
    update orders set status = 'in_delivery', dispute_open = false
      where id = v_dispute.order_id and status = 'disputed';
    update disputes set status = 'closed', resolution_note = p_note,
           resolved_by = auth.uid(), resolved_at = now() where id = p_dispute_id;
  end if;

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- WITHDRAWALS (earnings only released after payment + delivery verification)
-- ---------------------------------------------------------------------------
create or replace function public.request_withdrawal(
  p_amount_usd numeric,
  p_method text,
  p_destination jsonb default '{}'::jsonb
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_min numeric;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_amount_usd <= 0 then raise exception 'Amount must be positive'; end if;

  select coalesce((value #>> '{}')::numeric, 5) into v_min
  from settings where key = 'min_withdrawal_usd';

  if p_amount_usd < coalesce(v_min, 5) then
    raise exception 'Minimum withdrawal is $%', coalesce(v_min, 5)::text;
  end if;

  update wallets set available_usd = available_usd - p_amount_usd
  where seller_id = auth.uid() and available_usd >= p_amount_usd;

  if not found then
    raise exception 'Insufficient available balance';
  end if;

  insert into withdrawals (seller_id, amount_usd, method, destination)
  values (auth.uid(), p_amount_usd, p_method, p_destination)
  returning id into v_id;

  insert into notifications (user_id, type, title, body, link)
  select id, 'withdrawal_requested', 'Withdrawal request received',
         '$' || p_amount_usd::text || ' — awaiting administrator approval.', '/seller/earnings'
  from profiles where role = 'admin';

  return v_id;
end;
$$;

create or replace function public.process_withdrawal(
  p_withdrawal_id uuid,
  p_action text,            -- 'approve' | 'reject' | 'pay'
  p_note text default ''
)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_w withdrawals%rowtype;
begin
  if not public.is_admin_user(auth.uid()) then
    raise exception 'Admin only';
  end if;

  select * into v_w from withdrawals where id = p_withdrawal_id for update;
  if not found then raise exception 'Withdrawal not found'; end if;

  if p_action = 'reject' then
    update withdrawals set status = 'rejected', admin_note = p_note,
           processed_by = auth.uid(), processed_at = now() where id = p_withdrawal_id;
    -- return the reserved funds
    update wallets set available_usd = available_usd + v_w.amount_usd where seller_id = v_w.seller_id;
  elsif p_action = 'approve' then
    update withdrawals set status = 'approved', admin_note = p_note,
           processed_by = auth.uid(), processed_at = now() where id = p_withdrawal_id;
  elsif p_action = 'pay' then
    update withdrawals set status = 'paid', admin_note = p_note,
           processed_by = auth.uid(), processed_at = now() where id = p_withdrawal_id;
    update wallets set withdrawn_usd = withdrawn_usd + v_w.amount_usd where seller_id = v_w.seller_id;
  else
    raise exception 'Unknown action';
  end if;

  insert into notifications (user_id, type, title, body, link)
  values (v_w.seller_id, 'withdrawal_' || p_action,
          'Withdrawal ' || p_action || ' — $' || v_w.amount_usd::text,
          coalesce(p_note, ''), '/seller/earnings');

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Messaging helper
-- ---------------------------------------------------------------------------
create or replace function public.get_or_create_conversation(
  p_seller_id uuid,
  p_product_id uuid default null
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_buyer uuid := auth.uid();
begin
  if v_buyer is null then raise exception 'Authentication required'; end if;
  if v_buyer = p_seller_id then raise exception 'You cannot message yourself'; end if;

  select id into v_id from conversations
  where buyer_id = v_buyer and seller_id = p_seller_id
    and product_id is not distinct from p_product_id;

  if v_id is null then
    insert into conversations (buyer_id, seller_id, product_id)
    values (v_buyer, p_seller_id, p_product_id)
    returning id into v_id;
  end if;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Seller application (public form -> pending review)
-- ---------------------------------------------------------------------------
create or replace function public.apply_as_seller(
  p_display_name text default null,
  p_country text default null,
  p_bio text default null,
  p_payout_method text default null,
  p_payout_details jsonb default '{}'::jsonb
)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;

  update profiles set
    display_name = coalesce(nullif(p_display_name, ''), display_name),
    country = coalesce(nullif(p_country, ''), country),
    bio = coalesce(nullif(p_bio, ''), bio),
    payout_method = coalesce(nullif(p_payout_method, ''), payout_method),
    payout_details = case when p_payout_details = '{}'::jsonb then payout_details else p_payout_details end,
    role = case when role = 'buyer' then 'seller'::user_role else role end,
    seller_status = case
      when seller_status in ('none', 'rejected') then 'pending'::seller_status
      else seller_status
    end,
    seller_applied_at = now()
  where id = auth.uid();

  insert into notifications (user_id, type, title, body, link)
  select id, 'seller_application', 'New seller application',
         (select display_name from profiles where id = auth.uid()), '/admin/sellers'
  from profiles where role = 'admin';

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin: approve / reject / suspend sellers, adjust commission
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_seller_status(
  p_user_id uuid,
  p_status seller_status,
  p_note text default ''
)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin_user(auth.uid()) then raise exception 'Admin only'; end if;

  update profiles set
    seller_status = p_status,
    role = case
      when p_status = 'approved' then 'seller'::user_role
      when p_status = 'rejected' and role = 'seller' then 'buyer'::user_role
      else role
    end,
    seller_approved_at = case when p_status = 'approved' then now() else seller_approved_at end
  where id = p_user_id;

  insert into notifications (user_id, type, title, body, link)
  values (p_user_id, 'seller_status', 'Seller application ' || p_status::text,
          coalesce(p_note, ''), '/seller');

  insert into audit_logs (admin_id, action, entity, entity_id, data)
  values (auth.uid(), 'seller_status', 'profile', p_user_id::text,
          jsonb_build_object('status', p_status, 'note', p_note));

  return true;
end;
$$;

create or replace function public.admin_set_commission_rate(p_rate numeric)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin_user(auth.uid()) then raise exception 'Admin only'; end if;
  if p_rate is null or p_rate < 0 or p_rate > 50 then
    raise exception 'Commission must be between 0 and 50 percent';
  end if;

  insert into settings (key, value, updated_by)
  values ('commission_rate', to_jsonb(p_rate), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by;

  insert into audit_logs (admin_id, action, entity, entity_id, data)
  values (auth.uid(), 'commission_rate', 'settings', 'commission_rate',
          jsonb_build_object('rate', p_rate));

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin overview numbers (one call for the dashboard)
-- ---------------------------------------------------------------------------
create or replace function public.admin_overview()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_result jsonb;
begin
  if not public.is_admin_user(auth.uid()) then raise exception 'Admin only'; end if;

  select jsonb_build_object(
    'total_users',      (select count(*) from profiles),
    'total_buyers',     (select count(*) from profiles where role = 'buyer'),
    'total_sellers',    (select count(*) from profiles where role = 'seller'),
    'pending_sellers',  (select count(*) from profiles where seller_status = 'pending'),
    'total_products',   (select count(*) from products),
    'active_products',  (select count(*) from products where status = 'active'),
    'total_orders',     (select count(*) from orders),
    'completed_orders', (select count(*) from orders where status = 'completed'),
    'gross_sales_usd',  coalesce((select sum(total_usd) from orders where status in ('paid','in_delivery','delivered','completed')), 0),
    'revenue_usd',      coalesce((select sum(commission_usd) from orders where status in ('paid','in_delivery','delivered','completed')), 0),
    'pending_withdrawals_usd', coalesce((select sum(amount_usd) from withdrawals where status = 'pending'), 0),
    'pending_withdrawals_count', (select count(*) from withdrawals where status = 'pending'),
    'open_disputes',    (select count(*) from disputes where status in ('open','under_review')),
    'pending_refunds',  (select count(*) from refunds where status = 'pending'),
    'seller_balance_usd', coalesce((select sum(available_usd + pending_usd) from wallets), 0)
  ) into v_result;

  return v_result;
end;
$$;
