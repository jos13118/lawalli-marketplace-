/**
 * The single data layer used by every platform surface (storefront, seller
 * dashboard, admin dashboard). All reads and writes go to Supabase.
 */
import { supabase, callRpc } from './supabase';
import { absoluteUrl } from './site';
import type {
  AdminOverview,
  AppNotification,
  Category,
  Conversation,
  Dispute,
  Message,
  Order,
  OrderItem,
  Payment,
  Product,
  Profile,
  Refund,
  Review,
  Wallet,
  Withdrawal,
  CommissionOverview,
  EfootballStock,
  DeliveredCredential,
} from '../types';

/**
 * supabase-js collapses every non-2xx Edge Function response into the generic
 * "Edge Function returned a non-2xx status code", which tells a buyer nothing
 * and an operator even less. Our functions always answer `{ error: "…" }`, so
 * read the body back out and surface the real reason.
 */
async function functionErrorMessage(error: unknown): Promise<string> {
  const err = error as { message?: string; context?: Response };
  const ctx = err?.context;
  if (ctx && typeof ctx.json === 'function') {
    try {
      const body = (await ctx.json()) as { error?: unknown; message?: unknown };
      if (typeof body?.error === 'string' && body.error) return body.error;
      if (typeof body?.message === 'string' && body.message) return body.message;
    } catch {
      // body was not JSON — fall through to the generic message
    }
  }
  return err?.message ?? 'Request failed';
}

export interface ProductFilters {
  q?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  /** eFootball only — matchmaking rating band (2250–3400) */
  minRating?: number;
  maxRating?: number;
  /** eFootball only — exact ladder division */
  divisionPvp?: number;
  divisionAi?: number;
  sort?: 'newest' | 'price_low' | 'price_high' | 'top_rated';
  sellerId?: string;
  status?: string;
  /** admin: return every status instead of only active listings */
  allStatuses?: boolean;
  featured?: boolean;
  limit?: number;
  offset?: number;
}

const SELLER_FIELDS =
  'seller:profiles(id,username,display_name,avatar_url,is_verified,rating_avg,rating_count,total_sales,seller_status,country)';

export interface Paged<T> {
  items: T[];
  count: number;
}

export const api = {

  // =========================================================================
  // Auth
  // =========================================================================
  auth: {
    async signUp(input: {
      email: string;
      password: string;
      username: string;
      display_name?: string;
      country?: string;
      currency?: string;
      locale?: string;
      role?: 'buyer' | 'seller';
    }) {
      const { data, error } = await supabase.auth.signUp({
        email: input.email,
        password: input.password,
        options: {
          data: {
            username: input.username,
            display_name: input.display_name ?? input.username,
            country: input.country,
            currency: input.currency,
            locale: input.locale,
            role: input.role ?? 'buyer',
          },
          // Must resolve to an origin on the Supabase "Redirect URLs" allowlist,
          // otherwise GoTrue silently swaps it for the Site URL (this was the
          // localhost:3000 confirmation-link bug). See src/lib/site.ts.
          emailRedirectTo: absoluteUrl('/auth/callback'),
        },
      });
      if (error) throw new Error(error.message);
      return { user_id: data.user?.id ?? '', email: input.email };
    },

    async signIn(email: string, password: string) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message);
      return { user_id: data.user.id, email: data.user.email ?? email };
    },

    async signOut() {
      await supabase.auth.signOut();
    },

    async getSession(): Promise<{ id: string; email: string } | null> {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      return user ? { id: user.id, email: user.email ?? '' } : null;
    },

    async updatePassword(newPassword: string) {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw new Error(error.message);
    },

    async resetPassword(email: string) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        // Recovery keeps its original destination (/login picks up the hash
        // token via detectSessionInUrl and lands the user in their account).
        redirectTo: absoluteUrl('/login'),
      });
      if (error) throw new Error(error.message);
    },

    onAuthChange(callback: (user: { id: string; email: string } | null) => void) {
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        callback(session?.user ? { id: session.user.id, email: session.user.email ?? '' } : null);
      });
      return () => data.subscription.unsubscribe();
    },
  },

  // =========================================================================
  // Profiles
  // =========================================================================
  profile: {
    async get(userId: string): Promise<Profile | null> {
      if (!userId) return null;
      const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
      return (data as Profile) ?? null;
    },

    async update(userId: string, patch: Partial<Profile>): Promise<Profile | null> {
      const { data, error } = await supabase
        .from('profiles')
        .update(patch)
        .eq('id', userId)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as Profile;
    },

    async byUsername(username: string): Promise<Profile | null> {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .ilike('username', username)
        .maybeSingle();
      return (data as Profile) ?? null;
    },

    async listAll(): Promise<Profile[]> {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });
      return (data as Profile[]) ?? [];
    },
  },

  // =========================================================================
  // Catalog
  // =========================================================================
  categories: {
    async list(): Promise<Category[]> {
      const { data } = await supabase
        .from('categories')
        .select('*')
        .eq('active', true)
        .order('sort_order');
      return (data as Category[]) ?? [];
    },
  },

  products: {
    async list(filters: ProductFilters = {}): Promise<Paged<Product>> {

      let query = supabase
        .from('products')
        .select(`*, ${SELLER_FIELDS}, category:categories(id,slug,name)`, { count: 'exact' });

      if (!filters.sellerId && !filters.status && !filters.allStatuses) query = query.eq('status', 'active');
      if (filters.status) query = query.eq('status', filters.status);
      if (filters.sellerId) query = query.eq('seller_id', filters.sellerId);
      if (filters.featured) query = query.eq('featured', true);
      if (filters.category) query = query.eq('category_id', filters.category);
      if (filters.q) query = query.textSearch('search_vector', filters.q, { type: 'websearch' });
      if (filters.minPrice) query = query.gte('price_usd', filters.minPrice);
      if (filters.maxPrice) query = query.lte('price_usd', filters.maxPrice);
      // eFootball ranking filters (columns are NULL for every other game)
      if (filters.minRating) query = query.gte('efootball_rating', filters.minRating);
      if (filters.maxRating) query = query.lte('efootball_rating', filters.maxRating);
      if (filters.divisionPvp) query = query.eq('division_pvp', filters.divisionPvp);
      if (filters.divisionAi) query = query.eq('division_ai', filters.divisionAi);

      switch (filters.sort) {
        case 'price_low': query = query.order('price_usd', { ascending: true }); break;
        case 'price_high': query = query.order('price_usd', { ascending: false }); break;
        case 'top_rated': query = query.order('rating_avg', { ascending: false }); break;
        default: query = query.order('created_at', { ascending: false });
      }

      const offset = filters.offset ?? 0;
      const limit = filters.limit ?? 24;
      query = query.range(offset, offset + limit - 1);

      const { data, count, error } = await query;
      if (error) throw new Error(error.message);
      return { items: (data as unknown as Product[]) ?? [], count: count ?? 0 };
    },

    async bySlug(slug: string): Promise<Product | null> {
      const { data } = await supabase
        .from('products')
        .select(`*, ${SELLER_FIELDS}, category:categories(id,slug,name)`)
        .eq('slug', slug)
        .maybeSingle();
      if (data) void supabase.rpc('record_product_view', { p_product_id: (data as Product).id });
      return (data as unknown as Product) ?? null;
    },

    async byId(id: string): Promise<Product | null> {
      const { data } = await supabase
        .from('products')
        .select(`*, ${SELLER_FIELDS}, category:categories(id,slug,name)`)
        .eq('id', id)
        .maybeSingle();
      return (data as unknown as Product) ?? null;
    },

    async save(product: Partial<Product> & { id?: string }): Promise<Product> {
      if (product.id) {
        const { id, ...rest } = product;
        const { data, error } = await supabase
          .from('products')
          .update(rest)
          .eq('id', id)
          .select(`*, ${SELLER_FIELDS}`)
          .single();
        if (error) throw new Error(error.message);
        return data as unknown as Product;
      }
      const { data, error } = await supabase
        .from('products')
        .insert(product as Record<string, unknown>)
        .select(`*, ${SELLER_FIELDS}`)
        .single();
      if (error) throw new Error(error.message);
      return data as unknown as Product;
    },

    async remove(id: string): Promise<void> {
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (error) throw new Error(error.message);
    },

    async sellerProducts(sellerId: string, includeHidden = true): Promise<Product[]> {
      let query = supabase
        .from('products')
        .select(`*, category:categories(id,slug,name)`)
        .eq('seller_id', sellerId)
        .order('created_at', { ascending: false });
      if (!includeHidden) query = query.neq('status', 'draft');
      const { data } = await query;
      return (data as unknown as Product[]) ?? [];
    },
  },

  // =========================================================================
  // Reviews
  // =========================================================================
  reviews: {
    async forProduct(productId: string): Promise<Review[]> {
      const { data } = await supabase
        .from('reviews')
        .select('*, buyer:profiles(id,username,display_name,avatar_url), product:products(id,title,slug,images,delivery_type,has_credentials)')
        .eq('product_id', productId)
        .order('created_at', { ascending: false });
      return (data as unknown as Review[]) ?? [];
    },

    async forSeller(sellerId: string): Promise<Review[]> {
      const { data } = await supabase
        .from('reviews')
        .select('*, buyer:profiles(id,username,display_name,avatar_url), product:products(id,title,slug,images,delivery_type,has_credentials)')
        .eq('seller_id', sellerId)
        .order('created_at', { ascending: false });
      return (data as unknown as Review[]) ?? [];
    },

    async add(review: {
      product_id: string;
      seller_id: string;
      order_id: string;
      rating: number;
      comment: string;
      buyer_id: string;
    }): Promise<Review> {
      const { data, error } = await supabase
        .from('reviews')
        .insert(review)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as Review;
    },
  },

  // =========================================================================
  // Cart
  // =========================================================================
  cart: {
    async items(): Promise<Array<{ product_id: string; quantity: number; product?: Product }>> {
      const { data: auth } = await supabase.auth.getSession();
      if (!auth.session) return [];
      const { data } = await supabase
        .from('cart_items')
        .select(`*, product:products(*, ${SELLER_FIELDS})`)
        .order('created_at');
      return (data as unknown as Array<{ product_id: string; quantity: number; product?: Product }>) ?? [];
    },

    async add(productId: string, quantity = 1): Promise<void> {
      const { data: auth } = await supabase.auth.getSession();
      if (!auth.session) throw new Error('login_required');
      const { error } = await supabase
        .from('cart_items')
        .upsert(
          { product_id: productId, quantity, buyer_id: auth.session.user.id },
          { onConflict: 'buyer_id,product_id', ignoreDuplicates: false },
        );
      if (error) throw new Error(error.message);
    },

    async setQuantity(productId: string, quantity: number): Promise<void> {
      if (quantity <= 0) {
        await supabase.from('cart_items').delete().eq('product_id', productId);
        return;
      }
      const { error } = await supabase.from('cart_items').update({ quantity }).eq('product_id', productId);
      if (error) throw new Error(error.message);
    },

    async clear(): Promise<void> {
      await supabase.from('cart_items').delete().neq('product_id', '');
    },
  },

  // =========================================================================
  // Orders & payments
  // =========================================================================
  orders: {
    async create(currency: string, buyerNote: string, provider: string): Promise<string> {
      const { data, error } = await supabase.rpc('create_order_from_cart', {
        p_payment_provider: provider,
        p_currency: currency,
        p_buyer_note: buyerNote || null,
      });
      if (error) throw new Error(error.message);
      const row = Array.isArray(data) ? data[0] : data;
      return (row?.order_id ?? row?.id) as string;
    },

    async mine(): Promise<Order[]> {
      const { data } = await supabase
        .from('orders')
        .select(`*, order_items(*, seller:profiles(id,username,display_name,avatar_url,is_verified), product:products(id,title,slug,images,delivery_type,has_credentials))`)
        .order('created_at', { ascending: false });
      return (data as unknown as Order[]) ?? [];
    },

    async get(orderId: string): Promise<Order | null> {
      const { data } = await supabase
        .from('orders')
        .select(`*, buyer:profiles(id,username,display_name,country,avatar_url), order_items(*, seller:profiles(id,username,display_name,avatar_url,is_verified), product:products(id,title,slug,images,delivery_type,has_credentials))`)
        .eq('id', orderId)
        .maybeSingle();
      return (data as unknown as Order) ?? null;
    },

    /** Creates the hosted checkout session at the payment provider. */
    async checkout(orderId: string, provider: string, country: string | null): Promise<{ url?: string }> {
      const { data, error } = await supabase.functions.invoke('create-payment', {
        body: { order_id: orderId, provider, country },
      });
      if (error) throw new Error(await functionErrorMessage(error));
      if (data?.error) throw new Error(String(data.error));
      return { url: data.url as string };
    },

    async verify(orderId: string, provider: string, providerReference: string): Promise<void> {
      const { data, error } = await supabase.functions.invoke('verify-payment', {
        body: { order_id: orderId, provider, provider_reference: providerReference },
      });
      if (error) throw new Error(await functionErrorMessage(error));
      if (data?.error) throw new Error(String(data.error));
    },

    /**
     * Which gateways actually have their API credentials configured server-side.
     * Never returns secrets — only booleans — so checkout can skip a gateway
     * that would otherwise fail mid-payment.
     */
    async configured(): Promise<Record<string, boolean>> {
      try {
        // payment-methods is a read-only GET endpoint — invoke() defaults to
        // POST, which the function rejects, and the empty response would leave
        // un-keyed gateways visible in checkout.
        const { data, error } = await supabase.functions.invoke('payment-methods', { method: 'GET' });
        if (error || !data?.providers) return {};
        const out: Record<string, boolean> = {};
        for (const p of data.providers as Array<{ id: string; configured: boolean }>) {
          out[p.id] = Boolean(p.configured);
        }
        return out;
      } catch {
        return {};
      }
    },

    /**
     * Unlocks the stored login credentials for THIS buyer only, and only once
     * the payment has been verified. The server enforces both conditions.
     */
    async revealCredentials(orderId: string): Promise<DeliveredCredential[]> {
      const { data, error } = await supabase.rpc('reveal_order_credentials', {
        p_order_id: orderId,
      });
      if (error) throw new Error(error.message);
      return (data as DeliveredCredential[]) ?? [];
    },

    async markDelivered(
      orderId: string,
      evidence: Array<{ label: string; at: string; path?: string; url?: string; note?: string }>,
    ): Promise<void> {
      const { error } = await supabase.rpc('mark_item_delivered', {
        p_order_id: orderId,
        p_evidence: evidence,
      });
      if (error) throw new Error(error.message);
    },

    async complete(orderId: string): Promise<void> {
      const { error } = await supabase.rpc('complete_order', { p_order_id: orderId });
      if (error) throw new Error(error.message);
    },

    async cancel(orderId: string, reason = ''): Promise<void> {
      const { error } = await supabase.rpc('cancel_order', { p_order_id: orderId, p_reason: reason });
      if (error) throw new Error(error.message);
    },

    async openDispute(orderId: string, reason: string, description: string): Promise<void> {
      const { error } = await supabase.rpc('open_dispute', {
        p_order_id: orderId,
        p_reason: reason,
        p_description: description,
      });
      if (error) throw new Error(error.message);
    },

    async sellerOrders(sellerId: string): Promise<Array<{ order: Order; items: OrderItem[] }>> {
      const { data } = await supabase
        .from('order_items')
        .select('*, order:orders(*, buyer:profiles(id,username,display_name,country,avatar_url))')
        .eq('seller_id', sellerId)
        .order('created_at', { ascending: false });
      return ((data as unknown as OrderItem[]) ?? [])
        .map((item) => ({ items: [item], order: item.order as unknown as Order }))
        .filter((row) => Boolean(row.order));
    },

    async all(): Promise<Order[]> {
      const { data } = await supabase
        .from('orders')
        .select(`*, buyer:profiles(id,username,display_name,country,avatar_url), order_items(*)`)
        .order('created_at', { ascending: false });
      return (data as unknown as Order[]) ?? [];
    },

    async allItems(): Promise<OrderItem[]> {
      const { data } = await supabase
        .from('order_items')
        .select('*, order:orders(id,reference,status,buyer_id,created_at), seller:profiles(id,username,display_name)')
        .order('created_at', { ascending: false });
      return (data as unknown as OrderItem[]) ?? [];
    },
  },

  // =========================================================================
  // Seller
  // =========================================================================
  seller: {
    async wallet(sellerId: string): Promise<Wallet | null> {
      const { data } = await supabase.from('wallets').select('*').eq('seller_id', sellerId).maybeSingle();
      return (data as Wallet) ?? null;
    },

    async apply(payload: {
      display_name?: string;
      country?: string;
      bio?: string;
      payout_method?: string;
      payout_details?: Record<string, string>;
    }): Promise<void> {
      const { error } = await supabase.rpc('apply_as_seller', {
        p_display_name: payload.display_name ?? null,
        p_country: payload.country ?? null,
        p_bio: payload.bio ?? null,
        p_payout_method: payload.payout_method ?? null,
        p_payout_details: payload.payout_details ?? {},
      });
      if (error) throw new Error(error.message);
    },

    async withdrawals(sellerId: string): Promise<Withdrawal[]> {
      const { data } = await supabase
        .from('withdrawals')
        .select('*')
        .eq('seller_id', sellerId)
        .order('created_at', { ascending: false });
      return (data as Withdrawal[]) ?? [];
    },

    async requestWithdrawal(
      amountUsd: number,
      method: string,
      destination: Record<string, string>,
      source: 'auto' | 'seller_earnings' | 'platform_commission' = 'auto',
    ): Promise<void> {
      const { error } = await supabase.rpc('request_withdrawal', {
        p_amount_usd: amountUsd,
        p_method: method,
        p_destination: destination,
        p_source: source,
      });
      if (error) throw new Error(error.message);
    },

    /**
     * Platform commission the administrator has actually collected (real,
     * provider-confirmed orders) minus commission already requested or paid.
     * Non-administrators get zeros — this is not a seller's business.
     */
    async commission(): Promise<CommissionOverview> {
      const { data, error } = await supabase.rpc('get_commission_overview');
      if (error) throw new Error(error.message);
      return (data as CommissionOverview) ?? {
        is_admin: false,
        earned_usd: 0,
        requested_usd: 0,
        paid_usd: 0,
        available_usd: 0,
      };
    },
  },

  // =========================================================================
  // Messaging
  // =========================================================================
  messages: {
    async conversations(): Promise<Conversation[]> {
      const { data } = await supabase
        .from('conversations')
        .select(`
          *,
          buyer:profiles!conversations_buyer_id_fkey(id,username,display_name,avatar_url),
          seller:profiles!conversations_seller_id_fkey(id,username,display_name,avatar_url),
          product:products(id,title,slug)
        `)
        .order('last_message_at', { ascending: false });
      return (data as unknown as Conversation[]) ?? [];
    },

    async open(sellerId: string, productId?: string): Promise<string> {
      const { data, error } = await supabase.rpc('get_or_create_conversation', {
        p_seller_id: sellerId,
        p_product_id: productId ?? null,
      });
      if (error) throw new Error(error.message);
      return data as string;
    },

    async thread(conversationId: string): Promise<Message[]> {
      const { data } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true });
      return (data as Message[]) ?? [];
    },

    async send(conversationId: string, body: string): Promise<void> {
      const { data: auth } = await supabase.auth.getSession();
      if (!auth.session) throw new Error('login_required');
      const { error } = await supabase.from('messages').insert({
        conversation_id: conversationId,
        sender_id: auth.session.user.id,
        body,
      });
      if (error) throw new Error(error.message);
    },
  },

  // =========================================================================
  // Secure account credentials (seller side — never readable by buyers)
  // =========================================================================
  credentials: {
    /** Only the owning seller can read this; buyers go through the RPC. */
    async get(productId: string): Promise<{
      account_email: string;
      locked_at: string | null;
      delivered_count: number;
    } | null> {
      const { data, error } = await supabase
        .from('product_credentials')
        .select('product_id, account_email, locked_at, delivered_count')
        .eq('product_id', productId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data as { product_id: string; account_email: string; locked_at: string | null; delivered_count: number }) ?? null;
    },

    /**
     * Creates or replaces the credentials. The password is encrypted inside
     * the database — the stored plaintext column is always nulled by trigger.
     */
    async save(
      productId: string,
      input: { account_email: string; account_password?: string },
    ): Promise<void> {
      const { data: auth } = await supabase.auth.getSession();
      if (!auth.session) throw new Error('login_required');
      const row: Record<string, unknown> = {
        product_id: productId,
        seller_id: auth.session.user.id,
        account_email: input.account_email.trim(),
      };
      if (input.account_password && input.account_password.length > 0) {
        row.account_password = input.account_password;
      }
      const { error } = await supabase
        .from('product_credentials')
        .upsert(row, { onConflict: 'product_id' });
      if (error) throw new Error(error.message);
    },

    async remove(productId: string): Promise<void> {
      const { error } = await supabase
        .from('product_credentials')
        .delete()
        .eq('product_id', productId);
      if (error) throw new Error(error.message);
    },
  },

  // =========================================================================
  // eFootball stock (eFootball-exclusive seller inventory)
  // =========================================================================
  efootball: {
    /** Every eFootball account the seller holds, newest first. */
    async list(sellerId: string): Promise<EfootballStock[]> {
      const { data, error } = await supabase
        .from('efootball_stocks')
        .select('*')
        .eq('seller_id', sellerId)
        .order('created_at', { ascending: false });
      if (error) throw new Error(error.message);
      return (data as EfootballStock[]) ?? [];
    },

    async create(input: {
      name: string;
      rating: number;
      division_pvp?: number | null;
      division_ai?: number | null;
      details?: string | null;
      price_usd: number;
      quantity: number;
    }): Promise<EfootballStock> {
      const { data: auth } = await supabase.auth.getSession();
      if (!auth.session) throw new Error('login_required');
      const { data, error } = await supabase
        .from('efootball_stocks')
        .insert({
          seller_id: auth.session.user.id,
          name: input.name.trim(),
          rating: input.rating,
          division_pvp: input.division_pvp ?? null,
          division_ai: input.division_ai ?? null,
          details: input.details?.trim() || null,
          price_usd: input.price_usd,
          quantity: input.quantity,
        })
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as EfootballStock;
    },

    async update(
      id: string,
      patch: Partial<{
        name: string;
        rating: number;
        division_pvp: number | null;
        division_ai: number | null;
        details: string | null;
        price_usd: number;
        quantity: number;
        product_id: string | null;
      }>,
    ): Promise<void> {
      const clean: Record<string, unknown> = { ...patch };
      if (typeof clean.name === 'string') clean.name = String(clean.name).trim();
      if (typeof clean.details === 'string') clean.details = clean.details.trim() || null;
      const { error } = await supabase.from('efootball_stocks').update(clean).eq('id', id);
      if (error) throw new Error(error.message);
    },

    async remove(id: string): Promise<void> {
      const { error } = await supabase.from('efootball_stocks').delete().eq('id', id);
      if (error) throw new Error(error.message);
    },
  },

  // =========================================================================
  // Notifications
  // =========================================================================
  notifications: {
    async recent(limit = 20): Promise<AppNotification[]> {
      const { data } = await supabase
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);
      return (data as AppNotification[]) ?? [];
    },

    async markRead(id: string): Promise<void> {
      await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
    },
  },

  // =========================================================================
  // Admin
  // =========================================================================
  admin: {
    async overview(): Promise<AdminOverview> {
      const { data, error } = await supabase.rpc('admin_overview');
      if (error) throw new Error(error.message);
      return data as AdminOverview;
    },

    async setSellerStatus(userId: string, status: Profile['seller_status'], note = ''): Promise<void> {
      const { error } = await supabase.rpc('admin_set_seller_status', {
        p_user_id: userId,
        p_status: status,
        p_note: note,
      });
      if (error) throw new Error(error.message);
    },

    async processWithdrawal(id: string, action: 'approve' | 'reject' | 'pay', note = ''): Promise<void> {
      const { error } = await supabase.rpc('process_withdrawal', {
        p_withdrawal_id: id,
        p_action: action,
        p_note: note,
      });
      if (error) throw new Error(error.message);
    },

    async withdrawals(): Promise<Withdrawal[]> {
      const { data } = await supabase
        .from('withdrawals')
        .select('*, seller:profiles(id,username,display_name,country)')
        .order('created_at', { ascending: false });
      return (data as unknown as Withdrawal[]) ?? [];
    },

    async disputes(): Promise<Dispute[]> {
      const { data } = await supabase
        .from('disputes')
        .select('*, order:orders(id,reference,total_usd,status,buyer:profiles(id,username,display_name))')
        .order('created_at', { ascending: false });
      return (data as unknown as Dispute[]) ?? [];
    },

    async resolveDispute(id: string, outcome: 'refund' | 'release' | 'close', note: string): Promise<void> {
      const { error } = await supabase.rpc('resolve_dispute', {
        p_dispute_id: id,
        p_outcome: outcome,
        p_note: note,
      });
      if (error) throw new Error(error.message);
    },

    async refunds(): Promise<Refund[]> {
      const { data } = await supabase
        .from('refunds')
        .select('*, order:orders(id,reference,total_usd,status)')
        .order('created_at', { ascending: false });
      return (data as unknown as Refund[]) ?? [];
    },

    async processRefund(id: string, action: 'approve' | 'reject', note = ''): Promise<void> {
      const { error } = await supabase.rpc('process_refund', {
        p_refund_id: id,
        p_action: action,
        p_note: note,
      });
      if (error) throw new Error(error.message);
    },

    async payments(): Promise<Payment[]> {
      const { data } = await supabase
        .from('payments')
        .select('*, order:orders(id,reference,buyer:profiles(id,username))')
        .order('created_at', { ascending: false });
      return (data as unknown as Payment[]) ?? [];
    },

    async setCommissionRate(rate: number): Promise<void> {
      const { error } = await supabase.rpc('admin_set_commission_rate', { p_rate: rate });
      if (error) throw new Error(error.message);
    },

    async commissionRate(): Promise<number> {
      const { data } = await supabase.rpc('get_commission_rate');
      return Number(data ?? 10);
    },

    async getSetting<T>(key: string, fallback: T): Promise<T> {
      const { data } = await supabase.from('settings').select('value').eq('key', key).maybeSingle();
      return (data?.value as T) ?? fallback;
    },

    async setSetting<T>(key: string, value: T): Promise<void> {
      const { error } = await supabase.from('settings').upsert({ key, value }, { onConflict: 'key' });
      if (error) throw new Error(error.message);
    },
  },
};

function sortProducts(items: Product[], sort: NonNullable<ProductFilters['sort']>) {
  const list = [...items];
  switch (sort) {
    case 'price_low': return list.sort((a, b) => a.price_usd - b.price_usd);
    case 'price_high': return list.sort((a, b) => b.price_usd - a.price_usd);
    case 'top_rated': return list.sort((a, b) => b.rating_avg - a.rating_avg || b.rating_count - a.rating_count);
    default: return list.sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
  }
}

export { callRpc };
