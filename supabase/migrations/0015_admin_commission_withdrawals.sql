-- 0015_admin_commission_withdrawals.sql
--
-- The administrator is not a seller. The platform's commission is recorded on
-- each order (orders.commission_usd) and never enters a wallet, so the owner's
-- "Request withdrawal" button sat disabled forever — available_usd was always 0
-- — even after real commission had been collected.
--
-- This migration:
--   1. labels every withdrawal with the balance it drew from,
--   2. exposes collected commission (real paid orders only) as a spendable
--      balance for administrators,
--   3. lets request_withdrawal draw from either balance, and makes
--      process_withdrawal refund the correct one,
--   4. closes the hole where a client could insert a withdrawal row directly
--      and skip the balance check entirely.
--
-- No balance is invented: commission_available is derived from orders that the
-- payment provider actually confirmed.

alter table withdrawals
  add column if not exists source text not null default 'seller_earnings';

alter table withdrawals drop constraint if exists withdrawals_source_check;
alter table withdrawals add constraint withdrawals_source_check
  check (source in ('seller_earnings', 'platform_commission'));

create index if not exists withdrawals_source_idx on withdrawals (source, status);

-- Direct inserts bypass every balance rule, and nothing in the app performs
-- one: api.seller.requestWithdrawal() goes through the security-definer RPC
-- below. Lock the table down so the new commission balance cannot be claimed
-- by writing a row by hand.
drop policy if exists "withdrawals_request_own" on withdrawals;
create policy "withdrawals_request_own" on withdrawals
  for insert to authenticated with check (false);

-- ---------------------------------------------------------------------------
-- Commission balance (derived, never stored)
-- ---------------------------------------------------------------------------
create or replace function public.platform_commission_available()
returns numeric language sql security definer set search_path = public as $$
  select greatest(
    coalesce(
      (select sum(commission_usd) from orders
        where status in ('paid', 'in_delivery', 'delivered', 'completed')),
      0)
    - coalesce(
      (select sum(amount_usd) from withdrawals
        where source = 'platform_commission'
          and status in ('pending', 'approved', 'paid')),
      0),
    0);
$$;

comment on function public.platform_commission_available() is
  'Commission collected on confirmed orders, minus every commission withdrawal that is pending, approved or already paid. Rejected withdrawals return to the pool automatically.';

create or replace function public.get_commission_overview()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_earned   numeric := 0;
  v_requested numeric := 0;
  v_paid     numeric := 0;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  -- Platform-wide revenue is not a seller's business.
  if not public.is_admin_user(auth.uid()) then
    return jsonb_build_object(
      'is_admin', false, 'earned_usd', 0, 'requested_usd', 0,
      'paid_usd', 0, 'available_usd', 0);
  end if;

  select coalesce(sum(commission_usd), 0) into v_earned
    from orders where status in ('paid', 'in_delivery', 'delivered', 'completed');

  select coalesce(sum(amount_usd), 0) into v_requested
    from withdrawals
   where source = 'platform_commission' and status in ('pending', 'approved');

  select coalesce(sum(amount_usd), 0) into v_paid
    from withdrawals
   where source = 'platform_commission' and status = 'paid';

  return jsonb_build_object(
    'is_admin', true,
    'earned_usd', round(v_earned, 2),
    'requested_usd', round(v_requested, 2),
    'paid_usd', round(v_paid, 2),
    'available_usd', round(greatest(v_earned - v_requested - v_paid, 0), 2));
end;
$$;

comment on function public.get_commission_overview() is
  'Administrator view of collected platform commission: earned, reserved by pending requests, already paid out, and what is left to withdraw.';

-- ---------------------------------------------------------------------------
-- request_withdrawal — draw from seller earnings or, for admins, commission
-- ---------------------------------------------------------------------------
drop function if exists public.request_withdrawal(numeric, text, jsonb);
drop function if exists public.request_withdrawal(numeric, text);

create or replace function public.request_withdrawal(
  p_amount_usd   numeric,
  p_method       text,
  p_destination  jsonb default '{}'::jsonb,
  -- 'auto' picks the balance that can cover the amount; the UI passes an
  -- explicit source so the buyer knows which pot is being emptied.
  p_source       text  default 'auto'
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id         uuid;
  v_min        numeric;
  v_source     text;
  v_wallet     numeric := 0;
  v_commission numeric := 0;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_amount_usd is null or p_amount_usd <= 0 then
    raise exception 'Amount must be positive';
  end if;

  select coalesce((value #>> '{}')::numeric, 5) into v_min
    from settings where key = 'min_withdrawal_usd';

  if p_amount_usd < coalesce(v_min, 5) then
    raise exception 'Minimum withdrawal is $%', coalesce(v_min, 5)::text;
  end if;

  if p_source is null or p_source not in ('auto', 'seller_earnings', 'platform_commission') then
    raise exception 'Unknown withdrawal source "%"', coalesce(p_source, '');
  end if;

  select coalesce(available_usd, 0) into v_wallet
    from wallets where seller_id = auth.uid();

  if public.is_admin_user(auth.uid()) then
    v_commission := public.platform_commission_available();
  end if;

  if p_source = 'auto' then
    if v_wallet >= p_amount_usd then
      v_source := 'seller_earnings';
    elsif v_commission >= p_amount_usd then
      v_source := 'platform_commission';
    else
      raise exception 'Insufficient available balance';
    end if;
  else
    v_source := p_source;
  end if;

  if v_source = 'platform_commission' then
    if not public.is_admin_user(auth.uid()) then
      raise exception 'Only administrators can withdraw platform commission';
    end if;
    if p_amount_usd > v_commission then
      raise exception 'Amount exceeds the available commission balance ($%)',
        round(v_commission, 2)::text;
    end if;

    -- Nothing is debited here: commission is always recomputed from orders
    -- minus these withdrawal rows, so the row itself is the reservation.
    insert into withdrawals (seller_id, amount_usd, method, destination, source)
    values (auth.uid(), p_amount_usd, p_method, coalesce(p_destination, '{}'::jsonb), 'platform_commission')
    returning id into v_id;
  else
    update wallets set available_usd = available_usd - p_amount_usd
     where seller_id = auth.uid() and available_usd >= p_amount_usd;

    if not found then
      raise exception 'Insufficient available balance';
    end if;

    insert into withdrawals (seller_id, amount_usd, method, destination, source)
    values (auth.uid(), p_amount_usd, p_method, coalesce(p_destination, '{}'::jsonb), 'seller_earnings')
    returning id into v_id;
  end if;

  insert into notifications (user_id, type, title, body, link)
  select id, 'withdrawal_requested', 'Withdrawal request received',
         '$' || p_amount_usd::text || ' — awaiting administrator approval.', '/seller/earnings'
  from profiles where role = 'admin';

  return v_id;
end;
$$;

comment on function public.request_withdrawal(numeric, text, jsonb, text) is
  'Reserves funds and records a withdrawal request. Sellers draw from wallets.available_usd; administrators may draw from collected platform commission.';

-- ---------------------------------------------------------------------------
-- process_withdrawal — refund the balance the money actually came from
-- ---------------------------------------------------------------------------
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

  -- Guard against acting twice: a second "reject" would credit the wallet a
  -- second time, and a second "pay" would double-count the payout.
  if v_w.status <> 'pending' then
    raise exception 'Withdrawal is already %', v_w.status;
  end if;

  if p_action = 'reject' then
    update withdrawals set status = 'rejected', admin_note = p_note,
           processed_by = auth.uid(), processed_at = now() where id = p_withdrawal_id;
    -- Only seller earnings were debited. Commission was never taken out of a
    -- wallet — its status change alone returns it to the pool.
    if v_w.source = 'seller_earnings' then
      update wallets set available_usd = available_usd + v_w.amount_usd where seller_id = v_w.seller_id;
    end if;
  elsif p_action = 'approve' then
    update withdrawals set status = 'approved', admin_note = p_note,
           processed_by = auth.uid(), processed_at = now() where id = p_withdrawal_id;
  elsif p_action = 'pay' then
    update withdrawals set status = 'paid', admin_note = p_note,
           processed_by = auth.uid(), processed_at = now() where id = p_withdrawal_id;
    if v_w.source = 'seller_earnings' then
      update wallets set withdrawn_usd = withdrawn_usd + v_w.amount_usd where seller_id = v_w.seller_id;
    end if;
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

grant execute on function public.platform_commission_available() to authenticated;
grant execute on function public.get_commission_overview() to authenticated;
grant execute on function public.request_withdrawal(numeric, text, jsonb, text) to authenticated;
grant execute on function public.process_withdrawal(uuid, text, text) to authenticated;
