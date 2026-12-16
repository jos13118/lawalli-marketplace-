-- ===========================================================================
-- LAWALLI GAMING ACCOUNT SALES — 0008_efootball_stocks.sql
--
-- eFootball-exclusive seller inventory.
--
-- Every row is ONE eFootball account held in a seller's stock:
--   · custom stock name      (seller decides, renameable, deletable)
--   · eFootball rating       2250 – 3400 (the matchmaking rating)
--   · PvP division           Division 10 → Division 1
--   · AI division            Division 10 → Division 1
--   · account details        free text
--   · price + stock quantity
--
-- Nothing in here belongs to any other game: the checks are hard-coded to
-- eFootball's rating range and its 10-division ladder.
-- ===========================================================================

create table if not exists public.efootball_stocks (
  id            uuid primary key default gen_random_uuid(),
  seller_id     uuid not null references public.profiles (id) on delete cascade,

  -- custom name the seller gives this account in their stock
  name          text not null check (char_length(btrim(name)) between 1 and 80),

  -- eFootball matchmaking rating (2250 – 3400)
  rating        int not null check (rating between 2250 and 3400),

  -- eFootball ladder: 10 = lowest, 1 = champion. NULL = not placed yet.
  division_pvp  int check (division_pvp between 1 and 10),
  division_ai   int check (division_ai  between 1 and 10),

  details       text,
  price_usd     numeric(12, 2) not null default 0 check (price_usd >= 0),
  quantity      int not null default 1 check (quantity >= 0),

  -- optional link to a public marketplace listing created from this stock
  product_id    uuid references public.products (id) on delete set null,

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  constraint efootball_stocks_seller_name_key unique (seller_id, name)
);

create index if not exists efootball_stocks_seller_idx on public.efootball_stocks (seller_id, created_at desc);
create index if not exists efootball_stocks_product_idx on public.efootball_stocks (product_id);

drop trigger if exists efootball_stocks_updated_at on public.efootball_stocks;
create trigger efootball_stocks_updated_at before update on public.efootball_stocks
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row level security: sellers own their stock; the public can read it so a
-- listing can show stock availability.
-- ---------------------------------------------------------------------------
alter table public.efootball_stocks enable row level security;

drop policy if exists efootball_stocks_public_read on public.efootball_stocks;
create policy "efootball_stocks_public_read" on public.efootball_stocks
  for select using (true);

drop policy if exists efootball_stocks_insert_own on public.efootball_stocks;
create policy "efootball_stocks_insert_own" on public.efootball_stocks
  for insert with check (auth.uid() = seller_id);

drop policy if exists efootball_stocks_update_own on public.efootball_stocks;
create policy "efootball_stocks_update_own" on public.efootball_stocks
  for update using (auth.uid() = seller_id) with check (auth.uid() = seller_id);

drop policy if exists efootball_stocks_delete_own on public.efootball_stocks;
create policy "efootball_stocks_delete_own" on public.efootball_stocks
  for delete using (auth.uid() = seller_id);
