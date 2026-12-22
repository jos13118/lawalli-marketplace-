// Row types mirroring the Supabase schema (supabase/migrations/*.sql)

export type UserRole = 'buyer' | 'seller' | 'admin';
export type SellerStatus = 'none' | 'pending' | 'approved' | 'rejected' | 'suspended';
export type ProductStatus = 'draft' | 'active' | 'paused' | 'sold_out';
export type OrderStatus =
  | 'pending_payment'
  | 'payment_processing'
  | 'paid'
  | 'in_delivery'
  | 'delivered'
  | 'completed'
  | 'cancelled'
  | 'refunded'
  | 'disputed';
export type ItemDeliveryStatus =
  | 'awaiting_delivery'
  | 'delivered'
  | 'completed'
  | 'refunded'
  | 'disputed';
export type PaymentStatus = 'pending' | 'verified' | 'failed' | 'refunded';
export type WithdrawalStatus = 'pending' | 'approved' | 'rejected' | 'paid';
export type DisputeStatus = 'open' | 'under_review' | 'resolved_refund' | 'resolved_release' | 'closed';
export type RefundStatus = 'pending' | 'approved' | 'rejected' | 'completed';

export interface Profile {
  id: string;
  role: UserRole;
  username: string;
  display_name: string;
  avatar_url: string | null;
  country: string | null;
  currency: string;
  locale: string;
  phone: string | null;
  bio: string | null;
  website: string | null;
  seller_status: SellerStatus;
  seller_applied_at: string | null;
  seller_approved_at: string | null;
  is_verified: boolean;
  payout_method: string | null;
  payout_details: Record<string, unknown>;
  total_sales: number;
  rating_avg: number;
  rating_count: number;
  response_minutes: number | null;
  last_seen_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  name_fr: string | null;
  name_pt: string | null;
  description: string | null;
  icon: string | null;
  cover_url: string | null;
  sort_order: number;
  active: boolean;
  created_at: string;
}

export interface Product {
  id: string;
  seller_id: string;
  category_id: string | null;
  title: string;
  slug: string;
  description: string;
  price_usd: number;
  compare_at_usd: number | null;
  quantity: number;
  images: string[];
  attributes: Record<string, string | number | boolean>;
  platform: string | null;
  region: string | null;
  instant_delivery: boolean;
  warranty_days: number;
  status: ProductStatus;
  featured: boolean;
  views: number;
  sales_count: number;
  rating_avg: number;
  rating_count: number;
  // secure account delivery
  stock_name: string | null;
  game_name: string | null;
  delivery_type: 'account' | 'digital';
  has_credentials: boolean;
  efootball_rating: number | null;
  division_pvp: number | null;
  division_ai: number | null;
  /** in-game coins held by the account — eFootball / FC Mobile only */
  coin_amount: number | null;
  created_at: string;
  updated_at: string;
  // joined
  seller?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url' | 'is_verified' | 'rating_avg' | 'rating_count' | 'total_sales' | 'seller_status' | 'country'>;
  category?: Pick<Category, 'id' | 'slug' | 'name'> | null;
}

/** One eFootball account held in a seller's stock (eFootball-exclusive). */
export interface EfootballStock {
  id: string;
  seller_id: string;
  name: string;
  rating: number;
  division_pvp: number | null;
  division_ai: number | null;
  details: string | null;
  price_usd: number;
  quantity: number;
  product_id: string | null;
  created_at: string;
  updated_at: string;
}

/** A credential set unlocked for a buyer after their payment is verified. */
export interface DeliveredCredential {
  product_id: string;
  title: string;
  game_name: string;
  stock_name: string | null;
  efootball_rating: number | null;
  division_pvp: number | null;
  division_ai: number | null;
  account_email: string;
  account_password: string;
  order_reference: string;
}

export interface CartItem {
  id: string;
  buyer_id: string;
  product_id: string;
  quantity: number;
  created_at: string;
  product?: Product;
}

export interface Order {
  id: string;
  reference: string;
  buyer_id: string;
  status: OrderStatus;
  subtotal_usd: number;
  commission_rate: number;
  commission_usd: number;
  payment_fees_usd: number;
  total_usd: number;
  currency: string;
  amount_local: number | null;
  payment_provider: string | null;
  payment_reference: string | null;
  delivery_note: string | null;
  buyer_note: string | null;
  dispute_open: boolean;
  paid_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
  buyer?: Pick<Profile, 'id' | 'username' | 'display_name' | 'country' | 'avatar_url'>;
  order_items?: OrderItem[];
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  seller_id: string;
  title_snapshot: string;
  image_snapshot: string | null;
  price_usd: number;
  quantity: number;
  commission_rate: number;
  commission_usd: number;
  seller_earnings_usd: number;
  delivery_status: ItemDeliveryStatus;
  delivery_evidence: Array<{ label?: string; url?: string; path?: string; note?: string; at?: string }>;
  delivered_at: string | null;
  completed_at: string | null;
  created_at: string;
  seller?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url' | 'is_verified'>;
  product?: Pick<Product, 'id' | 'title' | 'slug' | 'images' | 'delivery_type' | 'has_credentials'> | null;
  // joined (seller dashboard query)
  order?: Order;
}

export interface Payment {
  id: string;
  order_id: string;
  provider: string;
  provider_reference: string | null;
  amount_usd: number;
  amount_local: number | null;
  currency: string;
  status: PaymentStatus;
  method: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
  // joined
  order?: { id: string; reference: string; buyer?: Pick<Profile, 'id' | 'username'> } | null;
}

export interface Wallet {
  seller_id: string;
  available_usd: number;
  pending_usd: number;
  withdrawn_usd: number;
  lifetime_earned_usd: number;
  updated_at: string;
}

export interface Withdrawal {
  id: string;
  seller_id: string;
  amount_usd: number;
  method: string;
  destination: Record<string, string>;
  status: WithdrawalStatus;
  /** Which balance the money came from: seller earnings, or the platform's
   *  collected commission (administrators only). */
  source?: 'seller_earnings' | 'platform_commission';
  admin_note: string | null;
  processed_at: string | null;
  created_at: string;
  // joined
  seller?: Pick<Profile, 'id' | 'username' | 'display_name' | 'country'>;
}

/** Platform commission, as reported by get_commission_overview(). */
export interface CommissionOverview {
  is_admin: boolean;
  /** Commission collected on provider-confirmed orders. */
  earned_usd: number;
  /** Reserved by pending or approved withdrawal requests. */
  requested_usd: number;
  /** Already paid out. */
  paid_usd: number;
  /** What the administrator can withdraw right now. */
  available_usd: number;
}

export interface Review {
  id: string;
  product_id: string | null;
  seller_id: string;
  buyer_id: string;
  order_id: string;
  rating: number;
  comment: string;
  reply: string | null;
  replied_at: string | null;
  created_at: string;
  buyer?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'>;
  product?: Pick<Product, 'id' | 'title' | 'slug' | 'images'> | null;
}

export interface Conversation {
  id: string;
  buyer_id: string;
  seller_id: string;
  product_id: string | null;
  buyer_unread: number;
  seller_unread: number;
  last_message_at: string;
  created_at: string;
  buyer?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'>;
  seller?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'>;
  product?: Pick<Product, 'id' | 'title' | 'slug'> | null;
  last_message?: { body: string; sender_id: string; created_at: string } | null;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  attachment_url: string | null;
  read_at: string | null;
  created_at: string;
}

export interface Dispute {
  id: string;
  order_id: string;
  order_item_id: string | null;
  opened_by: string;
  reason: string;
  description: string;
  evidence: unknown[];
  status: DisputeStatus;
  resolution_note: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
  order?: Order;
}

export interface Refund {
  id: string;
  order_id: string;
  order_item_id: string | null;
  amount_usd: number;
  reason: string;
  status: RefundStatus;
  requested_by: string;
  processed_at: string | null;
  created_at: string;
  order?: Order;
}

export interface AppNotification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
export interface CurrencyDef {
  code: string;
  name: string;
  symbol: string;
  rate: number;
  decimals: number;
  countries: string[];
}

export interface LocaleDef {
  code: string;
  name: string;
  flag: string;
}

export interface PaymentProviderDef {
  id: string;
  name: string;
  kind: string;
  enabled: boolean;
  test_mode: boolean;
  countries: string[];
  currencies: string[];
  methods: string[];
  note?: string;
}

export interface PlatformSettings {
  name: string;
  tagline: string;
  country: string;
  support_email: string;
  support_phone: string;
  whatsapp: string;
  site_url?: string;
}

export interface HomeContent {
  hero_title: string;
  hero_subtitle: string;
  hero_cta_buy: string;
  hero_cta_sell: string;
  stats: Array<{ label: string; value: string }>;
}

export interface AdminOverview {
  total_users: number;
  total_buyers: number;
  total_sellers: number;
  pending_sellers: number;
  total_products: number;
  active_products: number;
  total_orders: number;
  completed_orders: number;
  gross_sales_usd: number;
  revenue_usd: number;
  pending_withdrawals_usd: number;
  pending_withdrawals_count: number;
  open_disputes: number;
  pending_refunds: number;
  seller_balance_usd: number;
}
