-- ===========================================================================
-- LAWALLI GAMING ACCOUNT SALES — 0009_secure_account_delivery.sql
--
-- Secure, automated delivery of gaming-account login credentials.
--
--   · sellers store an account email + password with every listing
--   · passwords are encrypted at rest (pgcrypto, key held server-side)
--   · buyers never see either value until the payment is verified
--   · the moment payment clears the credentials are locked, the account is
--     marked sold, the order is auto-delivered and everything is audited
--   · only the buying user can decrypt, through reveal_order_credentials()
--
-- Excluded by design: coins / gems / in-game currency / consumables
-- (category "coins-items" is forced to delivery_type = 'digital' and never
-- gets credential columns populated).
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. New listing columns
-- ---------------------------------------------------------------------------
alter table products
  add column if not exists stock_name text,
  add column if not exists game_name text,
  add column if not exists delivery_type text not null default 'account'
    check (delivery_type in ('digital', 'account')),
  add column if not exists has_credentials boolean not null default false,
  add column if not exists efootball_rating integer
    check (efootball_rating is null or efootball_rating between 2250 and 3400),
  add column if not exists division_pvp integer
    check (division_pvp is null or division_pvp between 1 and 10),
  add column if not exists division_ai integer
    check (division_ai is null or division_ai between 1 and 10);

create index if not exists products_delivery_type_idx on products (delivery_type);

-- ---------------------------------------------------------------------------
-- 2. Delivery mode is derived from the game category.
--    Coins / gems / currency / consumables (coins-items) are ALWAYS digital
--    and therefore never receive credentials. Everything else defaults to
--    account delivery but the seller may opt out to 'digital'.
-- ---------------------------------------------------------------------------
create or replace function public.sync_delivery_type()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_slug text;
begin
  if new.category_id is null then
    return new;
  end if;

  select slug into v_slug from categories where id = new.category_id;

  if v_slug = 'coins-items' then
    new.delivery_type := 'digital';
    new.has_credentials := false;
    new.efootball_rating := null;
    new.division_pvp := null;
    new.division_ai := null;
  elsif new.delivery_type is null then
    new.delivery_type := 'account';
  end if;

  if new.delivery_type <> 'account' then
    new.has_credentials := false;
  end if;

  -- the flag may only be true while a credential row actually exists
  if new.has_credentials and new.id is not null and not exists (
    select 1 from product_credentials where product_id = new.id
  ) then
    new.has_credentials := false;
  end if;

  if new.game_name is null or btrim(new.game_name) = '' then
    new.game_name := coalesce((select name from categories where id = new.category_id), null);
  end if;

  return new;
end;
$$;

drop trigger if exists products_sync_delivery_type on products;
create trigger products_sync_delivery_type
  before insert or update on products
  for each row execute function public.sync_delivery_type();

-- ---------------------------------------------------------------------------
-- 3. Encryption key (server side only — no API role can ever read it)
-- ---------------------------------------------------------------------------
create table if not exists credential_keys (
  id          uuid primary key default gen_random_uuid(),
  key_material text not null,
  created_at  timestamptz not null default now()
);

alter table credential_keys enable row level security;
-- no policies at all: anon / authenticated always see zero rows
revoke all on credential_keys from public, anon, authenticated;
grant select on credential_keys to service_role;

insert into credential_keys (key_material)
select encode(extensions.gen_random_bytes(32), 'hex')
where not exists (select 1 from credential_keys);

-- ---------------------------------------------------------------------------
-- 4. Credential storage
-- ---------------------------------------------------------------------------
create table if not exists product_credentials (
  product_id          uuid primary key references public.products (id) on delete cascade,
  seller_id           uuid not null references public.profiles (id) on delete cascade,

  -- write-only input column: the trigger replaces it with ciphertext and
  -- stores NULL, so plaintext never survives a statement
  account_email       text not null check (char_length(account_email) between 3 and 254),
  account_password    text,
  account_password_enc text not null,

  -- set the instant a payment is verified; after that the seller is locked out
  locked_at           timestamptz,
  delivered_count     integer not null default 0,

  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists product_credentials_seller_idx on product_credentials (seller_id);

drop trigger if exists product_credentials_updated_at on product_credentials;
create trigger product_credentials_updated_at before update on product_credentials
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. Encryption helpers
-- ---------------------------------------------------------------------------
create or replace function public.credential_key()
returns text language plpgsql security definer set search_path = public as $$
declare
  v_key text;
begin
  select key_material into v_key from credential_keys order by created_at asc limit 1;
  if v_key is null or v_key = '' then
    raise exception 'Credential encryption key is not configured';
  end if;
  return v_key;
end;
$$;

create or replace function public.encrypt_credential(p_plain text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if p_plain is null or btrim(p_plain) = '' then
    return null;
  end if;
  return encode(extensions.pgp_sym_encrypt(p_plain, public.credential_key()), 'base64');
end;
$$;

create or replace function public.decrypt_credential(p_enc text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if p_enc is null or p_enc = '' then
    return null;
  end if;
  return extensions.pgp_sym_decrypt(decode(p_enc, 'base64'), public.credential_key())::text;
end;
$$;

-- the key itself is never callable from the API
revoke execute on function public.credential_key() from public, anon, authenticated, service_role;
-- sellers (and support tooling) may encrypt, nobody may decrypt directly
revoke execute on function public.encrypt_credential(text) from public, anon;
grant  execute on function public.encrypt_credential(text) to authenticated, service_role;
-- decryption happens only inside SECURITY DEFINER functions, or for edge jobs
revoke execute on function public.decrypt_credential(text) from public, anon, authenticated;
grant  execute on function public.decrypt_credential(text) to service_role;

-- ---------------------------------------------------------------------------
-- 6. Encrypt on every write, keep the password write-only
-- ---------------------------------------------------------------------------
create or replace function public.secure_credential_write()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.locked_at is null then
      update products set has_credentials = false where id = old.product_id and has_credentials;
    end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    if new.account_password is null or btrim(new.account_password) = '' then
      raise exception 'Account password is required';
    end if;
    new.account_password_enc := public.encrypt_credential(new.account_password);
    if new.seller_id is null then
      new.seller_id := auth.uid();
    end if;
    if new.seller_id is null then
      raise exception 'Seller is required';
    end if;
  else
    if old.locked_at is not null then
      raise exception 'These credentials are locked: the account has already been delivered to a buyer';
    end if;
    if new.account_password is not null and btrim(new.account_password) <> '' then
      new.account_password_enc := public.encrypt_credential(new.account_password);
    else
      new.account_password_enc := old.account_password_enc;
    end if;
    if new.account_email is null or btrim(new.account_email) = '' then
      new.account_email := old.account_email;
    end if;
    new.seller_id := old.seller_id;
  end if;

  new.account_password := null;   -- plaintext never reaches storage
  return new;
end;
$$;

drop trigger if exists product_credentials_secure_write on product_credentials;
create trigger product_credentials_secure_write
  before insert or update or delete on product_credentials
  for each row execute function public.secure_credential_write();

-- ---------------------------------------------------------------------------
-- 7. Row level security
--    · the owning seller may read and (while unlocked) write
--    · there is deliberately NO policy for anon/authenticated buyers —
--      credentials leave the database only through reveal_order_credentials()
-- ---------------------------------------------------------------------------
alter table product_credentials enable row level security;

drop policy if exists credentials_owner_read on product_credentials;
create policy "credentials_owner_read" on product_credentials
  for select using (seller_id = auth.uid());

drop policy if exists credentials_owner_insert on product_credentials;
create policy "credentials_owner_insert" on product_credentials
  for insert with check (seller_id = auth.uid());

drop policy if exists credentials_owner_update on product_credentials;
create policy "credentials_owner_update" on product_credentials
  for update using (seller_id = auth.uid() and locked_at is null)
             with check (seller_id = auth.uid() and locked_at is null);

drop policy if exists credentials_owner_delete on product_credentials;
create policy "credentials_owner_delete" on product_credentials
  for delete using (seller_id = auth.uid() and locked_at is null);

-- ---------------------------------------------------------------------------
-- 8. Buyer-facing reveal: only the paying user, only after payment
-- ---------------------------------------------------------------------------
create or replace function public.reveal_order_credentials(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_buyer uuid := auth.uid();
  v_order orders%rowtype;
begin
  if v_buyer is null then
    raise exception 'Authentication required';
  end if;

  select * into v_order from orders where id = p_order_id;
  if not found then
    raise exception 'Order not found';
  end if;
  if v_order.buyer_id <> v_buyer then
    raise exception 'Not allowed';
  end if;
  if v_order.status not in ('paid', 'in_delivery', 'delivered', 'completed') then
    raise exception 'Payment has not been confirmed for this order yet';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'product_id',       oi.product_id,
      'title',            oi.title_snapshot,
      'game_name',        coalesce(nullif(p.game_name, ''), c.name, 'Gaming Account'),
      'stock_name',       p.stock_name,
      'efootball_rating', p.efootball_rating,
      'division_pvp',     p.division_pvp,
      'division_ai',      p.division_ai,
      'account_email',    pc.account_email,
      'account_password', public.decrypt_credential(pc.account_password_enc),
      'order_reference',  v_order.reference
    ))
    from order_items oi
    join products p on p.id = oi.product_id
    left join categories c on c.id = p.category_id
    join product_credentials pc on pc.product_id = p.id
    where oi.order_id = p_order_id
      and p.delivery_type = 'account'
  ), '[]'::jsonb);
end;
$$;

revoke execute on function public.reveal_order_credentials(uuid) from public, anon;
grant  execute on function public.reveal_order_credentials(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 9. A delivered listing can no longer be deleted or repurposed by its seller
-- ---------------------------------------------------------------------------
create or replace function public.protect_delivered_credentials()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_locked boolean;
begin
  select exists(
    select 1 from product_credentials where product_id = old.id and locked_at is not null
  ) into v_locked;

  if tg_op = 'DELETE' then
    if old.has_credentials and v_locked then
      raise exception 'This account has been delivered to a buyer. The listing can no longer be deleted — contact support to open a dispute.';
    end if;
    return old;
  end if;

  if v_locked and old.has_credentials then
    if new.has_credentials is distinct from old.has_credentials
       or new.delivery_type is distinct from old.delivery_type
       or new.category_id is distinct from old.category_id then
      raise exception 'This account has already been delivered — its credentials cannot be changed. Contact support to open a dispute.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists products_protect_delivered on products;
create trigger products_protect_delivered
  before update or delete on products
  for each row execute function public.protect_delivered_credentials();

-- ---------------------------------------------------------------------------
-- 10. Concurrency: two buyers must never claim the same single-stock account.
--     Lock every product in the cart (in stable id order, so no deadlocks)
--     before the availability check runs.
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

  -- serialise concurrent checkouts over the same stock
  perform 1
  from (
    select id from products
    where id in (select product_id from cart_items where buyer_id = v_buyer)
    order by id
    for update
  ) locked;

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
-- 11. PAYMENTS: on verification, deliver the account automatically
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

  return true;
end;
$$;
