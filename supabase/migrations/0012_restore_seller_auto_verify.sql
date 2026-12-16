-- ===========================================================================
-- LAWALLI GAMING ACCOUNT SALES — 0012_restore_seller_auto_verify.sql
--
-- 0009 rewrote verify_order_payment for secure account delivery and dropped
-- the call to auto_verify_sellers_on_order() in the process, so a pending
-- seller was never approved after their first paid commission. Restore it.
-- ===========================================================================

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
  v_auto_delivered boolean := false;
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

  -- =======================================================================
  -- SECURE ACCOUNT DELIVERY (accounts only — never coins/currency/items)
  -- =======================================================================
  for v_item in
    select oi.id as item_id,
           oi.product_id,
           p.stock_name,
           p.game_name,
           p.has_credentials
    from order_items oi
    join products p on p.id = oi.product_id
    where oi.order_id = p_order_id
      and p.delivery_type = 'account'
      and p.has_credentials
  loop
    -- 1. freeze the credentials: the seller can never edit them again
    update product_credentials
       set locked_at = coalesce(locked_at, now()),
           delivered_count = delivered_count + 1
     where product_id = v_item.product_id
       and locked_at is null;

    -- 2. hand the item over automatically
    update order_items
       set delivery_status = 'delivered',
           delivered_at = now(),
           delivery_evidence = coalesce(delivery_evidence, '[]'::jsonb) || jsonb_build_array(
             jsonb_build_object('label', 'Automatic credential delivery', 'at', now())
           )
     where id = v_item.item_id
       and delivery_status = 'awaiting_delivery';

    -- 3. the account is sold
    update products
       set status = 'sold_out'
     where id = v_item.product_id
       and quantity <= 0;

    -- 4. transaction record
    insert into audit_logs (admin_id, action, entity, entity_id, data)
    values (null, 'account_delivered', 'order', v_order.id::text, jsonb_build_object(
      'product_id', v_item.product_id,
      'reference', v_order.reference,
      'buyer_id', v_order.buyer_id,
      'game_name', v_item.game_name,
      'stock_name', v_item.stock_name,
      'at', now()
    ));

    v_auto_delivered := true;
  end loop;

  if v_auto_delivered then
    update orders set status = 'in_delivery' where id = p_order_id and status = 'paid';

    insert into notifications (user_id, type, title, body, link)
    values (v_order.buyer_id, 'account_delivered', 'Your account has been delivered!',
            'Payment confirmed — your login details are now unlocked. Open your order to view and copy them.',
            '/orders/' || v_order.id);
  end if;

  -- =======================================================================
  -- First collected commission promotes a pending seller to approved.
  -- (dropped accidentally by 0009 — restored here)
  -- =======================================================================
  perform public.auto_verify_sellers_on_order(p_order_id);

  return true;
end;
$$;
