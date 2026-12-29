'use client';

import { Minus, Package, Plus, Search, UserRoundCheck, X } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, Facts } from '@/components/ui/card';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import {
  blankDraft,
  localPhone,
  missing,
  type OrderDraft,
  type OrderSource,
  type PaymentMethod,
  SOURCE_LABEL,
  SOURCES,
  takaField,
  toBody,
} from '@/features/orders/manual-order';
import { api, errorMessage, type Schemas } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatTaka, humanize } from '@/lib/format';

type District = Schemas['DistrictListDto_Output']['items'][number];
type Quote = Schemas['ManualOrderQuoteDto_Output'];
type PastOrder = Schemas['AdminOrderDetailDto_Output'];

interface Choice {
  variantId: string;
  name: string;
  detail: string;
  pricePaisa: number;
  imageUrl: string | null;
}

/** Every published finish with a price. */
function useChoices(): Choice[] | null {
  const toast = useToast();
  const [choices, setChoices] = useState<Choice[] | null>(null);
  useEffect(() => {
    void api
      .GET('/v1/admin/products', { params: { query: { limit: 100, status: 'ACTIVE' } } })
      .then(async ({ data, error }) => {
        if (!data) return toast('error', errorMessage(error));
        const products = await Promise.all(
          data.items.map((p) =>
            api
              .GET('/v1/admin/products/{id}', { params: { path: { id: p.id } } })
              .then((r) => r.data),
          ),
        );
        setChoices(
          products.flatMap((p) =>
            (p?.variants ?? []).flatMap((v) =>
              v.isActive && v.basePrice
                ? [
                    {
                      variantId: v.id,
                      name: p?.nameEn ?? v.sku,
                      detail: Object.values(v.options).map(humanize).join(' · ') || v.sku,
                      pricePaisa: v.basePrice.amountPaisa,
                      imageUrl: p?.media.find((m) => m.status === 'READY')?.url ?? null,
                    },
                  ]
                : [],
            ),
          ),
        );
      });
  }, [toast]);
  return choices;
}

function Thumb({ url }: { url: string | null }) {
  return (
    <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-sand text-stone">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- admin thumbnail of the stored file
        <img
          src={url}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <Package className="size-4" aria-hidden />
      )}
    </span>
  );
}

function NewOrder() {
  const router = useRouter();
  const toast = useToast();
  const phoneParam = useSearchParams().get('phone') ?? '';
  const choices = useChoices();
  const [districts, setDistricts] = useState<District[]>([]);
  const [d, setD] = useState<OrderDraft>(() => ({ ...blankDraft(), phone: phoneParam }));
  const [find, setFind] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [past, setPast] = useState<{ order: PastOrder; orders: number } | null>(null);
  const [saving, setSaving] = useState(false);
  /** One key per order typed in: a double click or a retry never makes a second order. */
  const key = useRef<{ id: string; body: string } | null>(null);
  const set = (patch: Partial<OrderDraft>) => setD((x) => ({ ...x, ...patch }));

  useEffect(() => {
    void api.GET('/v1/shipping/districts').then(({ data }) => setDistricts(data?.items ?? []));
  }, []);

  // Someone who ordered before: offer their name and address.
  const phone = localPhone(d.phone);
  useEffect(() => {
    let live = true;
    void (async () => {
      const list = phone
        ? (await api.GET('/v1/admin/orders', { params: { query: { q: phone, limit: 1 } } })).data
        : null;
      const id = list?.items[0]?.id;
      const order = id
        ? (await api.GET('/v1/admin/orders/{id}', { params: { path: { id } } })).data
        : null;
      if (live) setPast(order && list ? { order, orders: list.total } : null);
    })();
    return () => {
      live = false;
    };
  }, [phone]);

  // The server prices the order, so the total here is the total that is saved.
  const priceInput = JSON.stringify(
    d.items.length && d.area
      ? {
          items: d.items,
          address: { district: d.district, area: d.area, delivery: d.delivery },
          discountPaisa: takaField(d.discount) ?? 0,
          shippingFeePaisa: takaField(d.shippingFee),
        }
      : null,
  );
  useEffect(() => {
    let live = true;
    const body = JSON.parse(priceInput) as Schemas['ManualOrderQuoteRequestDto'] | null;
    const id = setTimeout(
      () => {
        if (!body) {
          setQuote(null);
          setQuoteError(null);
          return;
        }
        void api.POST('/v1/admin/orders/quote', { body }).then(({ data, error }) => {
          if (!live) return;
          setQuote(data ?? null);
          setQuoteError(data ? null : errorMessage(error));
        });
      },
      body ? 300 : 0,
    );
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [priceInput]);

  const byId = useMemo(() => new Map(choices?.map((c) => [c.variantId, c])), [choices]);
  const term = find.trim().toLowerCase();
  const shown = (choices ?? []).filter(
    (c) =>
      !d.items.some((i) => i.variantId === c.variantId) &&
      `${c.name} ${c.detail}`.toLowerCase().includes(term),
  );
  const setQty = (variantId: string, qty: number) =>
    set({
      items:
        qty < 1
          ? d.items.filter((i) => i.variantId !== variantId)
          : d.items.map((i) => (i.variantId === variantId ? { variantId, qty } : i)),
    });

  const areas = districts.find((x) => x.code === d.district)?.areas ?? [];
  const reusePast = () => {
    if (!past) return;
    const a = past.order.address;
    const known = districts
      .find((x) => x.code === a.district)
      ?.areas.some((x) => x.code === a.area);
    set({
      name: past.order.customerName,
      delivery: a.delivery,
      ...(known ? { district: a.district, area: a.area } : {}),
      ...(a.delivery === 'HOME' ? { line: a.line, landmark: a.landmark ?? '' } : {}),
    });
  };

  const problem = missing(d, quote?.totalPaisa ?? null);
  const blocked = problem ?? quoteError ?? (quote ? null : 'Working out the total…');
  const paid = d.method === 'COD' ? 0 : (takaField(d.paid) ?? 0);
  const due = quote ? Math.max(0, quote.totalPaisa - paid) : 0;

  const save = async () => {
    if (blocked || saving) return;
    const body = toBody(d);
    const text = JSON.stringify(body);
    if (key.current?.body !== text) key.current = { id: crypto.randomUUID(), body: text };
    setSaving(true);
    const { data, error, response } = await api.POST('/v1/admin/orders', {
      params: { header: { 'idempotency-key': key.current.id } },
      body,
    });
    if (!data) {
      setSaving(false);
      return toast(
        'error',
        response.status >= 500
          ? `${errorMessage(error)} Look in Orders before you save again: it may already be there.`
          : errorMessage(error),
      );
    }
    toast(
      'success',
      data.confirmed || !d.confirmed
        ? `Order ${data.orderCode} saved`
        : `Order ${data.orderCode} saved. Confirm its payment on this page.`,
    );
    router.push(`/orders/${data.orderId}`);
  };

  return (
    <>
      <PageHeader
        crumbs={[{ href: '/orders', label: 'Orders' }]}
        title="New order"
        description="For orders you take on WhatsApp, Facebook, the phone or in person."
      />
      <form
        className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="space-y-4">
          <Card>
            <CardHeader title="Customer" />
            <CardBody className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Mobile number">
                  <Input
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
                    placeholder="01XXXXXXXXX"
                    value={d.phone}
                    onChange={(e) => set({ phone: e.target.value })}
                    autoFocus
                  />
                </Field>
                <Field label="Name">
                  <Input
                    autoComplete="off"
                    value={d.name}
                    maxLength={100}
                    onChange={(e) => set({ name: e.target.value })}
                  />
                </Field>
              </div>
              {past ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-cream px-3 py-2.5 text-[0.8125rem]">
                  <p className="flex min-w-0 items-center gap-2">
                    <UserRoundCheck className="size-4 shrink-0 text-stone" aria-hidden />
                    <span>
                      <span className="font-medium">{past.order.customerName}</span> has ordered{' '}
                      {past.orders === 1 ? 'once' : `${past.orders} times`} before
                    </span>
                  </p>
                  <Button size="sm" variant="secondary" onClick={reusePast}>
                    Use last name and address
                  </Button>
                </div>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Ordered through">
                  <Select
                    value={d.source}
                    onChange={(e) => set({ source: e.target.value as OrderSource })}
                  >
                    {SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {SOURCE_LABEL[s]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Email (optional)" hint="Order updates are emailed here">
                  <Input
                    type="email"
                    autoComplete="off"
                    value={d.email}
                    onChange={(e) => set({ email: e.target.value })}
                  />
                </Field>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Products" />
            <CardBody className="space-y-4">
              {d.items.length ? (
                <ul className="divide-y divide-line rounded-xl border border-line">
                  {d.items.map(({ variantId, qty }) => {
                    const c = byId.get(variantId);
                    if (!c) return null;
                    const unit =
                      quote?.items.find((i) => i.variantId === variantId)?.unitPricePaisa ??
                      c.pricePaisa;
                    return (
                      <li key={variantId} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                        <Thumb url={c.imageUrl} />
                        <span className="min-w-32 flex-1 text-sm">
                          <span className="block font-medium">{c.name}</span>
                          <span className="block text-xs text-stone">
                            {c.detail} · {formatTaka(unit)}
                          </span>
                        </span>
                        <span className="flex items-center gap-1">
                          <Button
                            size="icon-sm"
                            variant="secondary"
                            aria-label={`One less ${c.name}`}
                            onClick={() => setQty(variantId, qty - 1)}
                          >
                            <Minus />
                          </Button>
                          <span className="w-8 text-center text-sm tabular" aria-live="polite">
                            {qty}
                          </span>
                          <Button
                            size="icon-sm"
                            variant="secondary"
                            aria-label={`One more ${c.name}`}
                            disabled={qty >= 100}
                            onClick={() => setQty(variantId, qty + 1)}
                          >
                            <Plus />
                          </Button>
                        </span>
                        <span className="w-20 text-right text-sm font-medium tabular">
                          {formatTaka(unit * qty)}
                        </span>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Remove ${c.name}`}
                          onClick={() => setQty(variantId, 0)}
                        >
                          <X />
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone"
                  aria-hidden
                />
                <Input
                  aria-label="Find a product"
                  placeholder="Find a product"
                  value={find}
                  onChange={(e) => setFind(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    e.preventDefault(); // Enter here picks the product, it never saves the order
                    if (term && shown[0]) {
                      set({ items: [...d.items, { variantId: shown[0].variantId, qty: 1 }] });
                      setFind('');
                    }
                  }}
                  className="pl-9"
                />
              </div>
              {!choices ? (
                <Skeleton className="h-40" />
              ) : (
                <ul className="grid max-h-80 gap-1 overflow-y-auto sm:grid-cols-2">
                  {shown.map((c) => (
                    <li key={c.variantId}>
                      <button
                        type="button"
                        onClick={() => {
                          set({ items: [...d.items, { variantId: c.variantId, qty: 1 }] });
                          setFind('');
                        }}
                        className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-ink/4 focus-visible:bg-ink/4"
                      >
                        <Thumb url={c.imageUrl} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{c.name}</span>
                          <span className="block truncate text-xs text-stone">{c.detail}</span>
                        </span>
                        <span className="text-[0.8125rem] text-stone tabular">
                          {formatTaka(c.pricePaisa)}
                        </span>
                      </button>
                    </li>
                  ))}
                  {shown.length === 0 ? (
                    <li className="px-2 py-3 text-sm text-stone">
                      {term ? 'No product matches.' : 'Every product is in this order.'}
                    </li>
                  ) : null}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Delivery" />
            <CardBody className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="How">
                  <Select
                    value={d.delivery}
                    onChange={(e) => set({ delivery: e.target.value as OrderDraft['delivery'] })}
                  >
                    <option value="HOME">Courier to the door</option>
                    <option value="PICKUP">Collects from workshop</option>
                  </Select>
                </Field>
                <Field label="District">
                  <Select
                    value={d.district}
                    onChange={(e) => set({ district: e.target.value, area: '' })}
                  >
                    {districts.map((x) => (
                      <option key={x.code} value={x.code}>
                        {x.nameEn}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Area">
                  <Select value={d.area} onChange={(e) => set({ area: e.target.value })}>
                    <option value="">Choose…</option>
                    {areas.map((a) => (
                      <option key={a.code} value={a.code}>
                        {a.nameEn}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              {d.delivery === 'HOME' ? (
                <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
                  <Field label="House, road, flat">
                    <Input
                      autoComplete="off"
                      maxLength={300}
                      value={d.line}
                      onChange={(e) => set({ line: e.target.value })}
                    />
                  </Field>
                  <Field label="Near (optional)">
                    <Input
                      autoComplete="off"
                      maxLength={120}
                      value={d.landmark}
                      onChange={(e) => set({ landmark: e.target.value })}
                    />
                  </Field>
                </div>
              ) : null}
              <Field label="Note (optional)" hint="Colour, gift message, best time to call">
                <Textarea
                  className="min-h-16"
                  maxLength={300}
                  value={d.note}
                  onChange={(e) => set({ note: e.target.value })}
                />
              </Field>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4 lg:sticky lg:top-4">
          <Card>
            <CardHeader title="Payment" />
            <CardBody className="space-y-4">
              <Field label="How the customer pays">
                <Select
                  value={d.method}
                  onChange={(e) => set({ method: e.target.value as PaymentMethod })}
                >
                  <option value="COD">Cash on delivery</option>
                  <option value="BKASH_MANUAL">Already sent bKash</option>
                  <option value="NAGAD_MANUAL">Already sent Nagad</option>
                </Select>
              </Field>
              {d.method !== 'COD' ? (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Amount sent (৳)">
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      value={d.paid}
                      onChange={(e) => set({ paid: e.target.value })}
                    />
                  </Field>
                  <Field label="Transaction ID">
                    <Input
                      autoComplete="off"
                      value={d.trxId}
                      onChange={(e) => set({ trxId: e.target.value.toUpperCase() })}
                    />
                  </Field>
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Discount (৳)">
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    placeholder="0"
                    value={d.discount}
                    onChange={(e) => set({ discount: e.target.value })}
                  />
                </Field>
                <Field label="Delivery fee (৳)">
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    placeholder={quote ? String(quote.standardShippingFeePaisa / 100) : 'Automatic'}
                    value={d.shippingFee}
                    onChange={(e) => set({ shippingFee: e.target.value })}
                  />
                </Field>
              </div>
              <Switch
                checked={d.confirmed}
                onChange={(confirmed) => set({ confirmed })}
                label="Confirm now"
                description={
                  d.method === 'COD'
                    ? 'You already spoke with the customer.'
                    : 'You already saw the money arrive.'
                }
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Total" />
            <CardBody>
              <Facts
                items={[
                  ['Products', quote ? formatTaka(quote.subtotalPaisa) : '—'],
                  ...(quote?.discountPaisa
                    ? ([['Discount', `−${formatTaka(quote.discountPaisa)}`]] as [string, string][])
                    : []),
                  ['Delivery', quote ? formatTaka(quote.shippingFeePaisa) : '—'],
                  [
                    <span key="t" className="font-semibold text-ink">
                      Total
                    </span>,
                    <span key="v" className="text-base font-semibold">
                      {quote ? formatTaka(quote.totalPaisa) : '—'}
                    </span>,
                  ],
                  ...(quote && paid
                    ? ([['To collect on delivery', formatTaka(due)]] as [string, string][])
                    : []),
                ]}
              />
              <Button type="submit" className="mt-5 w-full" disabled={Boolean(blocked) || saving}>
                {saving ? 'Saving…' : 'Save order'}
              </Button>
              <p
                role="status"
                className={cn(
                  'mt-2 min-h-4 text-center text-xs',
                  !problem && quoteError ? 'text-danger' : 'text-stone',
                )}
              >
                {blocked}
              </p>
            </CardBody>
          </Card>
        </div>
      </form>
    </>
  );
}

export default function NewOrderPage() {
  return (
    <Suspense>
      <NewOrder />
    </Suspense>
  );
}
