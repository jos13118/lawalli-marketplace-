-- 0014: an admin must never lose the admin role through the seller flow.
--
-- `admin_set_seller_status(admin_id, 'approved')` used to set role='seller' on
-- the target profile, silently demoting the platform owner and locking them out
-- of the dashboard (is_admin_user() checks role = 'admin'). Approving,
-- rejecting or suspending an admin is meaningless anyway, so refuse it outright.

create or replace function public.admin_set_seller_status(
  p_user_id uuid,
  p_status seller_status,
  p_note text default ''
)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin_user(auth.uid()) then raise exception 'Admin only'; end if;

  -- Never touch an admin profile: no approval, rejection or suspension may
  -- change an administrator's role or seller_status.
  if exists (select 1 from profiles where id = p_user_id and role = 'admin') then
    raise exception 'Admin profiles cannot be given a seller status';
  end if;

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
