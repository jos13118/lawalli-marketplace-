-- ===========================================================================
-- LAWALLI GAMING ACCOUNT SALES — 0001_initial_schema.sql
-- International multi-vendor gaming marketplace (Supabase / PostgreSQL)
-- ===========================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Enumerations
-- ---------------------------------------------------------------------------
create type user_role as enum ('buyer', 'seller', 'admin');
create type seller_status as enum ('none', 'pending', 'approved', 'rejected', 'suspended');
create type product_status as enum ('draft', 'active', 'paused', 'sold_out');
create type order_status as enum (
  'pending_payment', 'payment_processing', 'paid', 'in_delivery',
  'delivered', 'completed', 'cancelled', 'refunded', 'disputed'
);
create type item_delivery_status as enum (
  'awaiting_delivery', 'delivered', 'completed', 'refunded', 'disputed'
);
create type payment_status as enum ('pending', 'verified', 'failed', 'refunded');
create type withdrawal_status as enum ('pending', 'approved', 'rejected', 'paid');
create type dispute_status as enum ('open', 'under_review', 'resolved_refund', 'resolved_release', 'closed');
create type refund_status as enum ('pending', 'approved', 'rejected', 'completed');

-- ---------------------------------------------------------------------------
-- Profiles (one row per auth user)
-- ---------------------------------------------------------------------------
create table profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  role             user_role not null default 'buyer',
  username         text not null,
  display_name     text not null default '',
  avatar_url       text,
  country          text,                       -- ISO-3166-1 alpha-2 (e.g. SL, NG, GB)
  currency         text not null default 'USD',
  locale           text not null default 'en',
  phone            text,
  bio              text,
  website          text,
  seller_status    seller_status not null default 'none',
  seller_applied_at timestamptz,
  seller_approved_at timestamptz,
  is_verified      boolean not null default false,
  payout_method    text,
  payout_details   jsonb not null default '{}'::jsonb,
  total_sales      integer not null default 0,
  rating_avg       numeric(3,2) not null default 0,
  rating_count     integer not null default 0,
  response_minutes integer,
  last_seen_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint username_len check (char_length(username) between 3 and 32)
);

create unique index profiles_username_lower_idx on profiles (lower(username));
create index profiles_seller_status_idx on profiles (seller_status);
create index profiles_role_idx on profiles (role);

-- ---------------------------------------------------------------------------
-- Gaming categories
-- ---------------------------------------------------------------------------
create table categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  name        text not null,
  name_fr     text,
  name_pt     text,
  description text,
  icon        text,                            -- lucide icon name
  cover_url   text,
  sort_order  integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Product listings (multi-vendor)
-- ---------------------------------------------------------------------------
create table products (
  id                 uuid primary key default gen_random_uuid(),
  seller_id          uuid not null references profiles (id) on delete cascade,
  category_id        uuid references categories (id) on delete set null,
  title              text not null,
  slug               text not null unique,
  description        text not null default '',
  price_usd          numeric(12,2) not null check (price_usd > 0),
  compare_at_usd     numeric(12,2),
  quantity           integer not null default 1 check (quantity >= 0),
  images             jsonb not null default '[]'::jsonb,   -- ordered array, [0] = cover
  attributes         jsonb not null default '{}'::jsonb,   -- game-specific: rank, level, region...
  platform           text,
  region             text,
  instant_delivery   boolean not null default false,
  warranty_days      integer not null default 0 check (warranty_days >= 0),
  status             product_status not null default 'draft',
  featured           boolean not null default false,
  views              integer not null default 0,
  sales_count        integer not null default 0,
  rating_avg         numeric(3,2) not null default 0,
  rating_count       integer not null default 0,
  search_vector      tsvector generated always as (
                       to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, ''))
                     ) stored,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint title_len check (char_length(title) between 3 and 160)
);

create index products_seller_idx on products (seller_id);
create index products_category_idx on products (category_id);
create index products_status_idx on products (status);
create index products_price_idx on products (price_usd);
create index products_created_idx on products (created_at desc);
create index products_featured_idx on products (featured) where featured = true;
create index products_search_idx on products using gin (search_vector);
create index products_attributes_idx on products using gin (attributes);

-- ---------------------------------------------------------------------------
-- Shopping cart
-- ---------------------------------------------------------------------------
create table cart_items (
  id         uuid primary key default gen_random_uuid(),
  buyer_id   uuid not null references profiles (id) on delete cascade,
  product_id uuid not null references products (id) on delete cascade,
  quantity   integer not null default 1 check (quantity > 0),
  created_at timestamptz not null default now(),
  unique (buyer_id, product_id)
);

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
create table orders (
  id                 uuid primary key default gen_random_uuid(),
  reference          text not null unique,
  buyer_id           uuid not null references profiles (id) on delete restrict,
  status             order_status not null default 'pending_payment',
  subtotal_usd       numeric(12,2) not null,
  commission_rate    numeric(5,2)  not null,          -- snapshot at purchase time
  commission_usd     numeric(12,2) not null,
  payment_fees_usd   numeric(12,2) not null default 0,
  total_usd          numeric(12,2) not null,
  currency           text not null default 'USD',     -- display currency at checkout
  amount_local       numeric(12,2),                   -- total expressed in `currency`
  payment_provider   text,
  payment_reference  text,
  delivery_note      text,
  buyer_note         text,
  dispute_open       boolean not null default false,
  paid_at            timestamptz,
  completed_at       timestamptz,
  cancelled_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index orders_buyer_idx on orders (buyer_id, created_at desc);
create index orders_status_idx on orders (status);
create index orders_created_idx on orders (created_at desc);

create table order_items (
  id                   uuid primary key default gen_random_uuid(),
  order_id             uuid not null references orders (id) on delete cascade,
  product_id           uuid references products (id) on delete set null,
  seller_id            uuid not null references profiles (id) on delete restrict,
  title_snapshot       text not null,
  image_snapshot       text,
  price_usd            numeric(12,2) not null,
  quantity             integer not null default 1 check (quantity > 0),
  commission_rate      numeric(5,2) not null,
  commission_usd       numeric(12,2) not null,
  seller_earnings_usd  numeric(12,2) not null,
  delivery_status      item_delivery_status not null default 'awaiting_delivery',
  delivery_evidence    jsonb not null default '[]'::jsonb,
  delivered_at         timestamptz,
  completed_at         timestamptz,
  created_at           timestamptz not null default now()
);

create index order_items_order_idx on order_items (order_id);
create index order_items_seller_idx on order_items (seller_id, created_at desc);
create index order_items_seller_status_idx on order_items (seller_id, delivery_status);

-- ---------------------------------------------------------------------------
-- Payments (never trusted from the client — verified server-side)
-- ---------------------------------------------------------------------------
create table payments (
  id                 uuid primary key default gen_random_uuid(),
  order_id           uuid not null references orders (id) on delete cascade,
  provider           text not null,
  provider_reference text,
  amount_usd         numeric(12,2) not null,
  amount_local       numeric(12,2),
  currency           text not null,
  status             payment_status not null default 'pending',
  method             text,                          -- card | mobile_money | bank_transfer | wallet
  raw                jsonb not null default '{}'::jsonb,
  verified_at        timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index payments_order_idx on payments (order_id);
create index payments_status_idx on payments (status);
create unique index payments_provider_ref_idx on payments (provider, provider_reference)
  where provider_reference is not null;

-- ---------------------------------------------------------------------------
-- Seller wallets & withdrawals (commission handled per order item)
-- ---------------------------------------------------------------------------
create table wallets (
  seller_id            uuid primary key references profiles (id) on delete cascade,
  available_usd        numeric(12,2) not null default 0 check (available_usd >= 0),
  pending_usd          numeric(12,2) not null default 0 check (pending_usd >= 0),
  withdrawn_usd        numeric(12,2) not null default 0,
  lifetime_earned_usd  numeric(12,2) not null default 0,
  updated_at           timestamptz not null default now()
);

create table withdrawals (
  id            uuid primary key default gen_random_uuid(),
  seller_id     uuid not null references profiles (id) on delete cascade,
  amount_usd    numeric(12,2) not null check (amount_usd > 0),
  method        text not null,                      -- bank | mobile_money | paypal | paystack
  destination   jsonb not null default '{}'::jsonb,
  status        withdrawal_status not null default 'pending',
  admin_note    text,
  processed_by  uuid references profiles (id),
  processed_at  timestamptz,
  created_at    timestamptz not null default now()
);

create index withdrawals_seller_idx on withdrawals (seller_id, created_at desc);
create index withdrawals_status_idx on withdrawals (status);

-- ---------------------------------------------------------------------------
-- Reviews
-- ---------------------------------------------------------------------------
create table reviews (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid references products (id) on delete cascade,
  seller_id   uuid not null references profiles (id) on delete cascade,
  buyer_id    uuid not null references profiles (id) on delete cascade,
  order_id    uuid not null unique references orders (id) on delete cascade,
  rating      integer not null check (rating between 1 and 5),
  comment     text not null default '',
  reply       text,
  replied_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index reviews_seller_idx on reviews (seller_id, created_at desc);
create index reviews_product_idx on reviews (product_id);

-- ---------------------------------------------------------------------------
-- Messaging (buyer <-> seller)
-- ---------------------------------------------------------------------------
create table conversations (
  id              uuid primary key default gen_random_uuid(),
  buyer_id        uuid not null references profiles (id) on delete cascade,
  seller_id       uuid not null references profiles (id) on delete cascade,
  product_id      uuid references products (id) on delete set null,
  buyer_unread    integer not null default 0,
  seller_unread   integer not null default 0,
  last_message_at timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  unique (buyer_id, seller_id, product_id)
);

create index conversations_buyer_idx on conversations (buyer_id, last_message_at desc);
create index conversations_seller_idx on conversations (seller_id, last_message_at desc);

create table messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations (id) on delete cascade,
  sender_id       uuid not null references profiles (id) on delete cascade,
  body            text not null check (char_length(body) between 1 and 4000),
  attachment_url  text,
  read_at         timestamptz,
  created_at      timestamptz not null default now()
);

create index messages_conversation_idx on messages (conversation_id, created_at);

-- ---------------------------------------------------------------------------
-- Disputes & refunds
-- ---------------------------------------------------------------------------
create table disputes (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references orders (id) on delete cascade,
  order_item_id   uuid references order_items (id) on delete set null,
  opened_by       uuid not null references profiles (id) on delete restrict,
  reason          text not null,
  description     text not null default '',
  evidence        jsonb not null default '[]'::jsonb,
  status          dispute_status not null default 'open',
  resolution_note text,
  resolved_by     uuid references profiles (id),
  resolved_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index disputes_order_idx on disputes (order_id);
create index disputes_status_idx on disputes (status);

create table refunds (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references orders (id) on delete cascade,
  order_item_id uuid references order_items (id) on delete set null,
  amount_usd    numeric(12,2) not null check (amount_usd > 0),
  reason        text not null,
  status        refund_status not null default 'pending',
  requested_by  uuid not null references profiles (id) on delete restrict,
  processed_by  uuid references profiles (id),
  processed_at  timestamptz,
  created_at    timestamptz not null default now()
);

create index refunds_order_idx on refunds (order_id);
create index refunds_status_idx on refunds (status);

-- ---------------------------------------------------------------------------
-- Notifications & audit trail
-- ---------------------------------------------------------------------------
create table notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles (id) on delete cascade,
  type       text not null,
  title      text not null,
  body       text not null default '',
  link       text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on notifications (user_id, created_at desc);

create table audit_logs (
  id         uuid primary key default gen_random_uuid(),
  admin_id   uuid references profiles (id) on delete set null,
  action     text not null,
  entity     text,
  entity_id  text,
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_created_idx on audit_logs (created_at desc);

-- ---------------------------------------------------------------------------
-- Platform settings (key/value, JSON values)
-- ---------------------------------------------------------------------------
create table settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references profiles (id)
);

comment on table settings is
  'Platform configuration: commission_rate, currencies, payment_providers, payout_hold_days, platform info.';
