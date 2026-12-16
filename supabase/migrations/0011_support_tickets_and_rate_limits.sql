-- ===========================================================================
-- LAWALLI GAMING ACCOUNT SALES — 0011_support_tickets_and_rate_limits.sql
--
-- 1. Support tickets: how buyers and sellers reach the marketplace team
--    (complaints, payment questions, delivery problems, disputes).
-- 2. A tiny database rate limiter used by the most sensitive read path
--    (credential reveal) so a stolen session cannot be brute-force mined.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Support tickets
-- ---------------------------------------------------------------------------
create table if not exists support_tickets (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  order_id     uuid references public.orders (id) on delete set null,

  subject      text not null check (char_length(btrim(subject)) between 3 and 160),
  body         text not null check (char_length(btrim(body)) between 3 and 5000),
  category     text not null default 'general'
                 check (category in ('general', 'payment', 'delivery', 'dispute', 'account', 'other')),

  status       text not null default 'open'
                 check (status in ('open', 'in_progress', 'resolved', 'closed')),

  -- support answer
  reply        text,
  replied_at   timestamptz,
  replied_by   uuid references public.profiles (id) on delete set null,

  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists support_tickets_user_idx on support_tickets (user_id, created_at desc);
create index if not exists support_tickets_status_idx on support_tickets (status, created_at desc);

drop trigger if exists support_tickets_updated_at on support_tickets;
create trigger support_tickets_updated_at before update on support_tickets
  for each row execute function public.set_updated_at();

alter table support_tickets enable row level security;

drop policy if exists tickets_owner_read on support_tickets;
create policy "tickets_owner_read" on support_tickets
  for select using (user_id = auth.uid() or public.is_admin_user(auth.uid()));

drop policy if exists tickets_owner_insert on support_tickets;
create policy "tickets_owner_insert" on support_tickets
  for insert with check (user_id = auth.uid() and public.is_admin_user(auth.uid()) = false);

drop policy if exists tickets_owner_close on support_tickets;
create policy "tickets_owner_close" on support_tickets
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists tickets_admin_all on support_tickets;
create policy "tickets_admin_all" on support_tickets
  for all using (public.is_admin_user(auth.uid()))
  with check (public.is_admin_user(auth.uid()));

-- ---------------------------------------------------------------------------
-- 2. Rate limiter
--
--     select public.rate_limit('reveal:<user>', 30, interval '10 minutes');
--
-- Raises when the key is used more than p_max times inside p_window.
-- Rows are pruned opportunistically so the table stays tiny.
-- ---------------------------------------------------------------------------
create table if not exists rate_limit_events (
  id         bigint generated always as identity primary key,
  bucket     text not null,
  created_at timestamptz not null default now()
);

create index if not exists rate_limit_events_bucket_idx
  on rate_limit_events (bucket, created_at);

alter table rate_limit_events enable row level security;
revoke all on rate_limit_events from public, anon, authenticated;
grant select, insert, delete on rate_limit_events to service_role;

create or replace function public.rate_limit(
  p_bucket text,
  p_max integer,
  p_window interval
)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_count integer;
begin
  if p_max <= 0 then
    return true;
  end if;

  -- opportunistic cleanup: drop anything older than 10x the window
  delete from rate_limit_events
   where created_at < now() - greatest(p_window * 10, interval '1 hour');

  select count(*) into v_count
    from rate_limit_events
   where bucket = p_bucket
     and created_at > now() - p_window;

  if v_count >= p_max then
    raise exception 'Too many attempts. Please wait a moment and try again.';
  end if;

  insert into rate_limit_events (bucket) values (p_bucket);
  return true;
end;
$$;

revoke execute on function public.rate_limit(text, integer, interval) from public, anon;
grant  execute on function public.rate_limit(text, integer, interval) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Guard the credential reveal path with the limiter
--    (same signature, so existing callers keep working)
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

  -- a legitimate buyer checks their own handful of orders; a scraped session
  -- does not need to walk hundreds of them
  perform public.rate_limit('reveal:' || v_buyer::text, 60, interval '10 minutes');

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
      'coin_amount',      p.coin_amount,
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
