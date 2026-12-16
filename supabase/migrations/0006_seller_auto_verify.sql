-- ===========================================================================
-- LAWALLI GAMING ACCOUNT SALES — 0006_seller_auto_verify.sql
-- Store policy: sellers are verified AUTOMATICALLY once their first sale's
-- commission has been paid (i.e. the buyer's payment is verified server-side
-- and the platform commission is collected).
--
--   1. Pending sellers may create listings right away (they are otherwise
--      blocked by the products INSERT policy, which made a first sale
--      impossible before approval).
--   2. verify_order_payment() promotes every pending seller on the paid
--      order to 'approved', notifies them and writes an audit entry.
--
-- Admins can still reject / suspend manually — auto-verify only ever
-- promotes sellers whose status is 'pending'.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Helper: a seller who is allowed to list (pending = application in, they
-- can trade immediately; approved = already verified). SECURITY DEFINER so
-- the products policy never re-enters profiles RLS.
-- ---------------------------------------------------------------------------
create or replace function public.is_listable_seller()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from profiles
    where id = auth.uid()
      and role = 'seller'
      and seller_status in ('pending', 'approved')
  );
$$;

revoke execute on function public.is_listable_seller() from public;
grant execute on function public.is_listable_seller() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. Pending sellers can insert their own listings
-- ---------------------------------------------------------------------------
drop policy if exists "sellers_insert_own_products" on products;
create policy "sellers_insert_own_products" on products
  for insert with check (
    seller_id = auth.uid() and public.is_listable_seller()
  );

-- ---------------------------------------------------------------------------
-- 2. Auto-verify: called from verify_order_payment() once the order is paid
--    and the platform commission on that sale is collected.
-- ---------------------------------------------------------------------------
create or replace function public.auto_verify_sellers_on_order(p_order_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_seller record;
begin
  for v_seller in
    select distinct seller_id
    from order_items
    where order_id = p_order_id
  loop
    update profiles set
      seller_status = 'approved',
      seller_approved_at = coalesce(seller_approved_at, now())
    where id = v_seller.seller_id
      and role = 'seller'
      and seller_status = 'pending';

    if found then
      insert into notifications (user_id, type, title, body, link)
      values (
        v_seller.seller_id,
        'seller_status',
        'Your seller account is verified',
        'Your first sale commission has been paid — the store has verified you automatically. The Verified badge is now live on your profile.',
        '/seller'
      );

      insert into audit_logs (admin_id, action, entity, entity_id, data)
      values (
        null,
        'auto_verify_seller',
        'profile',
        v_seller.seller_id::text,
        jsonb_build_object('order_id', p_order_id, 'trigger', 'commission_paid')
      );
    end if;
  end loop;
end;
$$;

revoke execute on function public.auto_verify_sellers_on_order(uuid) from public;
grant execute on function public.auto_verify_sellers_on_order(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Hook into payment verification: after the payment is verified and the
--    seller earnings are moved to pending, promote any pending sellers.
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

  -- commission on this sale is now paid to the platform:
  -- automatically verify every pending seller on the order
  perform public.auto_verify_sellers_on_order(p_order_id);

  return true;
end;
$$;
