-- ===========================================================================
-- LAWALLI GAMING ACCOUNT SALES — 0010_coin_balance.sql
--
-- In-game coin balance shown on a listing — eFootball and FC Mobile only.
--
-- The marketplace sells accounts, so the coin count is a property OF the
-- account (how much currency the buyer inherits), not a sellable consumable.
-- It is deliberately restricted to the two football titles; every other
-- category stores NULL and never renders the field.
-- ===========================================================================

alter table products
  add column if not exists coin_amount integer
    check (coin_amount is null or coin_amount >= 0);

comment on column products.coin_amount is
  'In-game coins held by the listed account. eFootball / FC Mobile only.';

-- ---------------------------------------------------------------------------
-- Keep the restriction in the database, not just in the UI: whenever the
-- category is not eFootball or EA SPORTS FC the value is cleared.
-- ---------------------------------------------------------------------------
create or replace function public.sync_listing_game_fields()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_slug text;
begin
  if new.category_id is not null then
    select slug into v_slug from categories where id = new.category_id;
  end if;

  if v_slug is null or v_slug not in ('efootball', 'ea-sports-fc') then
    new.coin_amount := null;
  end if;

  if v_slug is distinct from 'efootball' then
    -- the rating / division ladder belongs to eFootball alone
    new.efootball_rating := null;
    new.division_pvp := null;
    new.division_ai := null;
  end if;

  return new;
end;
$$;

drop trigger if exists products_sync_game_fields on products;
create trigger products_sync_game_fields
  before insert or update on products
  for each row execute function public.sync_listing_game_fields();
