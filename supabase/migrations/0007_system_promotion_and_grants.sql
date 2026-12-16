-- ===========================================================================
-- LAWALLI GAMING ACCOUNT SALES — 0007_system_promotion_and_grants.sql
--
-- 1. protect_profile_update() reverted the automatic seller verification:
--    verify_order_payment() runs as SECURITY DEFINER invoked by the payment
--    edge functions with the service-role key, so auth.uid() is null and the
--    trigger treated the promotion as an unauthorised self-grant and put
--    seller_status back to 'pending'. A null auth.uid() can only mean a
--    server-side context (service role / security definer) — real users
--    always have a uid, and RLS already blocks them from touching rows they
--    do not own — so system contexts are allowed through.
--
-- 2. verify_order_payment() must never be callable from the browser: it
--    marks orders as paid. Only the payment edge functions (service role)
--    may execute it. Without this, any client could settle its own order
--    with a matching amount and receive goods without paying.
-- ===========================================================================

create or replace function public.protect_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Server-side settlement (service role / security definer, e.g. the
  -- automatic verification after a commission is paid): no end user is
  -- attached to this request, and RLS already gated row access above.
  if auth.uid() is null then
    return new;
  end if;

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

-- Payment settlement is server-to-server only: payment edge functions hold
-- the service-role key; browsers hold only anon/authenticated keys.
revoke execute on function public.verify_order_payment(uuid, text, text, numeric, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.verify_order_payment(uuid, text, text, numeric, text, jsonb)
  to service_role;
