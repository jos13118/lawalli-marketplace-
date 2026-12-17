import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
  Save,
  X,
  Plus,
  ChevronLeft,
  Sparkles,
  KeyRound,
  Lock,
  ShieldCheck,
  PackageCheck,
  Coins,
  Upload,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../lib/i18n';
import { placeholderCover } from '../../lib/covers';
import { uploadProductImage } from '../../lib/storage';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { Spinner, LoadingBlock } from '../../components/ui/Feedback';
import { Badge } from '../../components/ui/Badge';
import { RatingTable } from '../../components/efootball/RatingTable';
import { DivisionTable } from '../../components/efootball/DivisionTable';
import type { Category, Product } from '../../types';

const EMPTY = {
  title: '',
  category_id: '',
  description: '',
  price: '',
  compare_at: '',
  quantity: '1',
  platform: '',
  region: '',
  instant_delivery: false,
  warranty_days: '0',
  status: 'active' as Product['status'],
  images: [] as string[],
  // secure account delivery columns
  stock_name: '',
  game_name: '',
  account_email: '',
  account_password: '',
  delivery_status: 'available' as 'available' | 'sold',
  // eFootball-only ranking
  efootball_rating: null as number | null,
  division_pvp: null as number | null,
  division_ai: null as number | null,
  // in-game coin balance (eFootball / FC Mobile only)
  coin_amount: '',
};

export default function ListingForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const { t } = useI18n();
  const { user } = useAuth();
  const { commissionRate } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(editing);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [imageDraft, setImageDraft] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [existingCreds, setExistingCreds] = useState<{
    account_email: string;
    locked_at: string | null;
    delivered_count: number;
  } | null>(null);

  useEffect(() => {
    void api.categories.list().then(setCategories).catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      try {
        const product = await api.products.byId(id);
        if (cancelled || !product) return;
        setForm({
          title: product.title,
          category_id: product.category_id ?? '',
          description: product.description,
          price: String(product.price_usd),
          compare_at: product.compare_at_usd != null ? String(product.compare_at_usd) : '',
          quantity: String(product.quantity),
          platform: product.platform ?? '',
          region: product.region ?? '',
          instant_delivery: product.instant_delivery,
          warranty_days: String(product.warranty_days),
          status: product.status,
          images: [...(product.images ?? [])],
          stock_name: product.stock_name ?? '',
          game_name: product.game_name ?? '',
          account_email: '',
          account_password: '',
          delivery_status: product.status === 'sold_out' ? 'sold' : 'available',
          efootball_rating: product.efootball_rating,
          division_pvp: product.division_pvp,
          division_ai: product.division_ai,
          coin_amount: product.coin_amount != null ? String(product.coin_amount) : '',
        });
        const creds = await api.credentials.get(product.id);
        if (!cancelled && creds) {
          setExistingCreds(creds);
          setForm((cur) => ({ ...cur, account_email: creds.account_email }));
        }
      } catch {
        toast.error('Could not load the listing');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === form.category_id) ?? null,
    [categories, form.category_id],
  );
  /** coins / gems / currency never carry login credentials */
  const isCoinsCategory = selectedCategory?.slug === 'coins-items';
  const isEfootball = selectedCategory?.slug === 'efootball';
  /** the coin balance only exists for eFootball and FC Mobile accounts */
  const showsCoins =
    selectedCategory?.slug === 'efootball' || selectedCategory?.slug === 'ea-sports-fc';
  const needsCredentials = Boolean(form.category_id) && !isCoinsCategory;
  const credsLocked = Boolean(existingCreds?.locked_at);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const commissionPreview = useMemo(() => {
    const price = Number(form.price) || 0;
    return Math.round(price * 100) / 100;
  }, [form.price]);

  const addImage = () => {
    const url = imageDraft.trim();
    if (!url) return;
    set('images', [...form.images, url]);
    setImageDraft('');
  };

  /** Upload screenshots straight from the seller's device into Supabase Storage. */
  const onPickFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    if (!user) {
      toast.error('Sign in first');
      return;
    }
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const file of files) {
        urls.push(await uploadProductImage(user.id, file));
      }
      set('images', [...form.images, ...urls]);
      toast.success(urls.length === 1 ? 'Image uploaded' : `${urls.length} images uploaded`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const generateCover = () => {
    if (!form.title) {
      toast.error('Add a title first');
      return;
    }
    set('images', [...form.images, placeholderCover(form.title, form.images.length)]);
  };

  const setDeliveryStatus = (value: 'available' | 'sold') => {
    set('delivery_status', value);
    if (value === 'sold') {
      set('status', 'sold_out');
      set('quantity', '0');
    } else {
      setForm((cur) => ({
        ...cur,
        status: cur.status === 'sold_out' ? 'active' : cur.status,
      }));
      if (Number(form.quantity || 0) <= 0) set('quantity', '1');
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!form.title.trim()) return toast.error('Title is required');
    const price = Number(form.price);
    if (!price || price <= 0) return toast.error('Enter a valid price above $0');

    const email = form.account_email.trim();
    const password = form.account_password;
    const hasExisting = Boolean(existingCreds);

    if (needsCredentials && !credsLocked) {
      if (!email) return toast.error(t('ld.needCredentials'));
      if (!email.includes('@')) return toast.error('Enter a valid account email');
      if (!password && !hasExisting) return toast.error(t('ld.needCredentials'));
    }

    setBusy(true);
    try {
      const soldOut = form.delivery_status === 'sold';
      const payload: Partial<Product> & { id?: string; seller_id?: string } = {
        title: form.title.trim(),
        category_id: form.category_id || null,
        description: form.description.trim(),
        price_usd: price,
        compare_at_usd: form.compare_at ? Number(form.compare_at) : null,
        quantity: soldOut ? 0 : Math.max(0, Number(form.quantity) || 0),
        platform: form.platform.trim() || null,
        region: form.region.trim() || null,
        instant_delivery: form.instant_delivery,
        warranty_days: Math.max(0, Number(form.warranty_days) || 0),
        status: soldOut ? 'sold_out' : form.status,
        images: form.images,
        attributes: {},
        stock_name: form.stock_name.trim() || null,
        game_name: form.game_name.trim() || null,
        delivery_type: isCoinsCategory ? 'digital' : 'account',
        efootball_rating: isEfootball ? form.efootball_rating : null,
        division_pvp: isEfootball ? form.division_pvp : null,
        division_ai: isEfootball ? form.division_ai : null,
        coin_amount:
          showsCoins && form.coin_amount.trim() !== ''
            ? Math.max(0, Number(form.coin_amount) || 0)
            : null,
      };
      if (editing && id) payload.id = id;
      else payload.seller_id = user.id;

      const saved = await api.products.save(payload);

      // --- secure account delivery -------------------------------------
      if (needsCredentials && !credsLocked && email) {
        await api.credentials.save(saved.id, {
          account_email: email,
          account_password: password || undefined,
        });
        await api.products.save({ id: saved.id, has_credentials: true });
        toast.success(t('ld.credentialsSaved'));
      } else if ((!needsCredentials || !email) && hasExisting && !credsLocked) {
        await api.credentials.remove(saved.id);
        await api.products.save({ id: saved.id, has_credentials: false });
      }
      // -----------------------------------------------------------------

      toast.success(editing ? 'Listing updated' : 'Listing created');
      navigate('/seller/listings', { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingBlock />;

  return (
    <div className="max-w-3xl">
      <Link
        to="/seller/listings"
        className="mb-4 inline-flex items-center gap-1 text-sm text-ink-400 hover:text-gold-400"
      >
        <ChevronLeft className="h-4 w-4" /> {t('seller.listings')}
      </Link>

      <h1 className="text-xl font-bold text-white sm:text-2xl">
        {editing ? t('seller.editListing') : t('seller.newListing')}
      </h1>
      <p className="mt-1 text-sm text-ink-400">
        Clear listings with real details convert best. Commission: 10% of the sale price.
      </p>

      <form onSubmit={submit} className="mt-5 space-y-5">
        <section className="card space-y-4 p-5">
          <Field label="Title" required hint="e.g. eFootball 2026 — Legend squad, full auth">
            <Input
              value={form.title}
              onChange={(e) => set('title', e.target.value)}
              placeholder="eFootball account with 300 coins"
              maxLength={140}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('common.category')}>
              <Select
                value={form.category_id}
                onChange={(e) => set('category_id', e.target.value)}
              >
                <option value="">Select…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('common.status')}>
              <Select value={form.status} onChange={(e) => set('status', e.target.value as Product['status'])}>
                <option value="draft">{t('status.draft')}</option>
                <option value="active">{t('status.active')}</option>
                <option value="paused">{t('status.paused')}</option>
              </Select>
            </Field>
          </div>

          <Field label={t('product.description')} required>
            <Textarea
              rows={6}
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
              placeholder="Describe the account: rank, level, region, what is included, delivery time…"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Price (USD)" required>
              <Input
                inputMode="decimal"
                value={form.price}
                onChange={(e) => set('price', e.target.value)}
                placeholder="9.99"
              />
            </Field>
            <Field label="Compare-at price" hint="Optional strikethrough">
              <Input
                inputMode="decimal"
                value={form.compare_at}
                onChange={(e) => set('compare_at', e.target.value)}
                placeholder="14.99"
              />
            </Field>
            <Field label="Quantity in stock">
              <Input
                inputMode="numeric"
                value={form.quantity}
                onChange={(e) => set('quantity', e.target.value)}
              />
            </Field>
          </div>

          <div className="rounded-xl border border-gold-500/30 bg-gold-500/10 px-4 py-3 text-sm">
            <p className="flex items-center justify-between">
              <span className="text-gold-200">Sale price</span>
              <span className="font-semibold text-white">${commissionPreview.toFixed(2)}</span>
            </p>
            <p className="mt-1 flex items-center justify-between text-ink-300">
              <span>Platform commission ({commissionRate}%)</span>
              <span className="text-gold-400">
                −${((commissionPreview * commissionRate) / 100).toFixed(2)}
              </span>
            </p>
            <p className="mt-1 flex items-center justify-between border-t border-gold-500/20 pt-1.5">
              <span className="text-gold-200">You earn</span>
              <span className="font-semibold text-ok-400">
                ${(commissionPreview * (1 - commissionRate / 100)).toFixed(2)}
              </span>
            </p>
          </div>
        </section>

        <section className="card space-y-4 p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-ink-400">Media</h2>
          <div className="flex flex-wrap gap-2.5">
            {form.images.map((url, index) => (
              <span key={`${url}-${index}`} className="relative">
                <img
                  src={url}
                  alt=""
                  className="h-20 w-24 rounded-lg border border-ink-700 object-cover"
                />
                <button
                  type="button"
                  onClick={() => set('images', form.images.filter((_, i) => i !== index))}
                  className="absolute -right-2 -top-2 rounded-full border border-ink-600 bg-ink-800 p-1 text-ink-300 hover:text-danger-400"
                  aria-label={t('common.delete')}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="flex min-w-60 flex-1 gap-2">
              <Input
                value={imageDraft}
                onChange={(e) => setImageDraft(e.target.value)}
                placeholder="https://image-url…"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addImage();
                  }
                }}
              />
              <button type="button" className="btn-secondary shrink-0" onClick={addImage}>
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              className="btn-secondary shrink-0"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? <Spinner className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
              {uploading ? 'Uploading…' : 'Upload images'}
            </button>
            <button type="button" className="btn-ghost shrink-0 text-xs" onClick={generateCover}>
              <Sparkles className="h-4 w-4" /> Generate cover
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
              multiple
              className="hidden"
              onChange={(e) => void onPickFiles(e)}
            />
          </div>
          <p className="text-xs text-ink-500">
            First image is the cover. Upload straight from your device (PNG, JPG or WEBP, max 5 MB
            each) — files are stored securely in Supabase Storage, or paste an image URL.
          </p>
        </section>

        <section className="card space-y-4 p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-ink-400">
            Delivery & details
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t('product.platform')}>
              <Input
                value={form.platform}
                onChange={(e) => set('platform', e.target.value)}
                placeholder="Mobile / PC / PS5"
              />
            </Field>
            <Field label={t('product.region')}>
              <Input
                value={form.region}
                onChange={(e) => set('region', e.target.value)}
                placeholder="Worldwide / Africa"
              />
            </Field>
            <Field label={`${t('product.warranty')} (${t('product.days')})`}>
              <Input
                inputMode="numeric"
                value={form.warranty_days}
                onChange={(e) => set('warranty_days', e.target.value)}
              />
            </Field>
          </div>
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-ink-700 bg-ink-900/60 p-3.5">
            <input
              type="checkbox"
              checked={form.instant_delivery}
              onChange={(e) => set('instant_delivery', e.target.checked)}
              className="h-4 w-4 accent-gold-500"
            />
            <span className="text-sm text-ink-200">
              {t('product.instant')}
              <span className="block text-xs text-ink-500">
                Credentials delivered automatically right after payment.
              </span>
            </span>
          </label>
        </section>

        {/* ============================================================
            SECURE ACCOUNT DELIVERY — game, stock name, email, password,
            delivery status. Excluded for coins / gems / consumables.
            ============================================================ */}
        {!form.category_id ? (
          <section className="card p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-ink-400">
              {t('ld.section')}
            </h2>
            <p className="mt-2 text-sm text-ink-400">{t('ld.sectionHint')}</p>
            <p className="mt-3 rounded-xl border border-dashed border-ink-600 px-4 py-3 text-xs text-ink-500">
              {t('common.category')} → {t('ld.gameNameHint')}
            </p>
          </section>
        ) : isCoinsCategory ? (
          <section className="card p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-ink-400">
              <PackageCheck className="h-4 w-4 text-volt-400" /> {t('ld.section')}
            </h2>
            <p className="mt-2 text-sm text-ink-400">{t('ld.excluded')}</p>
            <p className="mt-3 rounded-xl border border-ink-700 bg-ink-900/60 px-4 py-3 text-xs text-ink-500">
              {t('product.instant')} · {t('ld.deliveryStatus')}: {t('ld.available')}
            </p>
          </section>
        ) : (
          <section className="card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-ink-400">
                <KeyRound className="h-4 w-4 text-gold-400" /> {t('ld.section')}
              </h2>
              <Badge tone={credsLocked ? 'warn' : 'ok'}>
                <Lock className="h-3.5 w-3.5" />
                {credsLocked ? t('ld.locked') : t('ld.hidden')}
              </Badge>
            </div>
            <p className="text-sm text-ink-400">{t('ld.sectionHint')}</p>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('ld.gameName')} hint={t('ld.gameNameHint')}>
                <Input
                  value={form.game_name}
                  onChange={(e) => set('game_name', e.target.value)}
                  placeholder={selectedCategory?.name ?? 'eFootball 2026'}
                  maxLength={80}
                  disabled={credsLocked}
                />
              </Field>
              <Field label={t('ld.stockName')} hint={t('ld.stockNameHint')}>
                <Input
                  value={form.stock_name}
                  onChange={(e) => set('stock_name', e.target.value)}
                  placeholder="Legend Squad #01"
                  maxLength={80}
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('ld.email')} required={!credsLocked} hint={t('ld.emailHint')}>
                <Input
                  type="email"
                  autoComplete="off"
                  value={form.account_email}
                  onChange={(e) => set('account_email', e.target.value)}
                  placeholder="owner@example.com"
                  disabled={credsLocked}
                  invalid={!credsLocked && form.account_email !== '' && !form.account_email.includes('@')}
                />
              </Field>
              <Field
                label={t('ld.password')}
                required={!credsLocked && !existingCreds}
                hint={existingCreds && !credsLocked ? t('ld.passwordKeep') : t('ld.passwordHint')}
              >
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={form.account_password}
                  onChange={(e) => set('account_password', e.target.value)}
                  placeholder="••••••••"
                  disabled={credsLocked}
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('ld.deliveryStatus')}>
                <Select
                  value={form.delivery_status}
                  onChange={(e) => setDeliveryStatus(e.target.value as 'available' | 'sold')}
                >
                  <option value="available">{t('ld.available')}</option>
                  <option value="sold">{t('ld.sold')}</option>
                </Select>
              </Field>
              <div className="flex items-end">
                <p className="flex w-full items-start gap-2 rounded-xl border border-ok-500/30 bg-ok-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-ok-300">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                  {t('ld.autoDeliver')}
                </p>
              </div>
            </div>

            {credsLocked && (
              <p className="flex items-start gap-2 rounded-xl border border-warn-500/40 bg-warn-500/10 px-3.5 py-3 text-xs leading-relaxed text-warn-300">
                <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                {t('ld.locked')}
              </p>
            )}
          </section>
        )}

        {/* ============================================================
            IN-GAME COIN BALANCE — eFootball & FC Mobile only
            ============================================================ */}
        {showsCoins && (
          <section className="card space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-ink-400">
                <Coins className="h-4 w-4 text-gold-400" /> {t('ld.coins')}
              </h2>
              <Badge tone="gold">{selectedCategory?.name}</Badge>
            </div>
            <p className="text-sm text-ink-400">{t('ld.coinsHint')}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('ld.coinAmount')} hint={t('ld.coinAmountHint')}>
                <Input
                  inputMode="numeric"
                  value={form.coin_amount}
                  onChange={(e) => set('coin_amount', e.target.value)}
                  placeholder="250000"
                  maxLength={12}
                />
              </Field>
            </div>
            <p className="rounded-xl border border-ink-700 bg-ink-900/60 px-3.5 py-2.5 text-xs text-ink-500">
              {t('ld.coinsNote')}
            </p>
          </section>
        )}

        {/* ============================================================
            eFOOTBALL-ONLY RATING + DIVISION SELECTION
            ============================================================ */}
        {isEfootball && (
          <section className="space-y-4">
            <RatingTable
              value={form.efootball_rating}
              onChange={(rating) => set('efootball_rating', rating)}
            />
            <DivisionTable
              pvp={form.division_pvp}
              ai={form.division_ai}
              onChange={(mode, value) =>
                set(mode === 'pvp' ? 'division_pvp' : 'division_ai', value)
              }
            />
          </section>
        )}

        <div className="flex flex-wrap gap-3">
          <button type="submit" className="btn-primary px-6" disabled={busy}>
            {busy ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            {busy ? t('common.saving') : editing ? t('common.save') : t('common.create')}
          </button>
          <Link to="/seller/listings" className="btn-ghost">
            {t('common.cancel')}
          </Link>
        </div>
      </form>
    </div>
  );
}
