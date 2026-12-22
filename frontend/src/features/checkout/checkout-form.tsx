'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { LinePhoto, type ProductPhotos } from '@/features/cart/line-photo';
import { checkoutStarted, orderPlaced } from '@/features/analytics/events';
import { forgetCart } from '@/features/cart/cart-thunks';
import { useCart } from '@/features/cart/use-cart';
import { type Locale } from '@/i18n/config';
import { type Dictionary } from '@/i18n/dictionaries/en';
import { fill, formatNumber, formatTaka } from '@/i18n/format';
import { toApiError } from '@/shared/api/errors';
import { type CheckoutQuote, type District, type PaymentMethod } from '@/shared/api/types';
import { checkoutErrorText, normalizePhone, normalizeTrxId } from '@/shared/lib/forms';
import { href } from '@/shared/lib/site';
import { visitor } from '@/shared/lib/visitor-client';
import { Button, ButtonLink } from '@/shared/ui/button';
import { CopyText } from '@/shared/ui/copy-text';
import { Field, Input } from '@/shared/ui/field';
import { Turnstile } from '@/shared/ui/turnstile';
import { useCheckoutMutation, useCheckoutQuoteMutation } from '@/store/api';
import { useAppDispatch } from '@/store/hooks';
import { couponProblem, normalizeCoupon } from './coupon';
import { FormNotice } from '@/features/legal/form-notice';
import { focusFirstInvalid } from '@/shared/lib/focus-invalid';
import { type AccountPrefill } from '@/features/account/account-gate';
import { authed } from '@/features/account/session';
import { useCustomer } from '@/features/account/use-customer';
import { Skeleton } from '@/shared/ui/skeleton';
import { type SavedAddress } from '@/shared/api/types';
import { AreaSelects, divisionOf } from './area-selects';

type Copy = Pick<Dictionary, 'checkout' | 'ui' | 'cart' | 'products' | 'product' | 'offers'> & {
  /** Product photos by slug, for the order lines. */
  photos: ProductPhotos;
};

interface Fields {
  name: string;
  phone: string;
  email: string;
  delivery: 'HOME' | 'PICKUP';
  division: string;
  district: string;
  area: string;
  line: string;
  landmark: string;
  label: '' | 'HOME' | 'OFFICE';
  note: string;
  trxId: string;
}
type FieldErrors = Partial<Record<keyof Fields | 'turnstile', string>>;

const EMPTY: Fields = {
  name: '',
  phone: '',
  email: '',
  delivery: 'HOME',
  division: '',
  district: '',
  area: '',
  line: '',
  landmark: '',
  label: '',
  note: '',
  trxId: '',
};

function CheckoutFormInner({
  lang,
  districts,
  copy,
  account,
}: {
  lang: Locale;
  districts: District[];
  copy: Copy;
  account?: AccountPrefill;
}) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { cart, token } = useCart();
  const [requestQuote] = useCheckoutQuoteMutation();
  const [placeOrder, { isLoading: sending }] = useCheckoutMutation();
  const [fields, setFields] = useState<Fields>(
    account ? { ...EMPTY, name: account.name, phone: account.phone, email: account.email } : EMPTY,
  );
  // Signed-in customers: their saved addresses (default filled in), or save a new one.
  const [saved, setSaved] = useState<SavedAddress[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [saveNew, setSaveNew] = useState(true);
  const applySaved = (a: SavedAddress) => {
    setChosen(a.id);
    setFields((f) => ({
      ...f,
      name: a.recipientName,
      phone: a.phone.replace(/^\+88/, ''),
      division: divisionOf(districts, a.district),
      district: a.district,
      area: a.area,
      line: a.line,
      landmark: a.landmark ?? '',
      label: a.label ?? '',
    }));
  };
  useEffect(() => {
    if (!account) return;
    void authed<{ items: SavedAddress[] }>('/v1/me/addresses')
      .then((r) => {
        setSaved(r.items);
        const first = r.items.find((a) => a.isDefault);
        if (first) applySaved(first);
      })
      .catch(() => setSaved([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once per signed-in visit
  }, [account]);
  // Editing the address turns a saved one into a new one.
  const setAddress = (patch: Partial<Fields>) => {
    setChosen(null);
    setFields((f) => ({ ...f, ...patch }));
  };
  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileKey, setTurnstileKey] = useState(0);
  // The applied coupon (sent with every quote) and what the customer is typing.
  const [coupon, setCoupon] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);
  // One Idempotency-Key per distinct order attempt: a retry of the same payload reuses it.
  const attempt = useRef<{ key: string; payload: string } | null>(null);
  const announced = useRef(false);
  const c = copy.checkout;
  const items = cart?.items ?? [];

  useEffect(() => {
    if (announced.current || !cart?.items.length) return;
    announced.current = true;
    dispatch(checkoutStarted({ valuePaisa: cart.subtotalPaisa }));
  }, [cart, dispatch]);

  // Delivery fee, totals, advance and allowed payment methods for the chosen address.
  useEffect(() => {
    const area = fields.area;
    if (!token || !fields.district || !area || !cart?.items.length) return;
    const timer = setTimeout(() => {
      requestQuote({
        'x-cart-token': token,
        quoteRequestDto: {
          district: fields.district,
          area,
          delivery: fields.delivery,
          ...(coupon ? { couponCode: coupon } : {}),
        },
      })
        .unwrap()
        .then((next) => {
          setQuote(next);
          // A quote without a code keeps the reason the last code was refused on screen.
          if (coupon) setCouponError(null);
          setMethod((m) =>
            m && next.allowedPaymentMethods.includes(m)
              ? m
              : (next.allowedPaymentMethods[0] ?? null),
          );
        })
        .catch((error: unknown) => {
          const problem = coupon ? couponProblem(error, copy.offers.coupon.reasons, lang) : null;
          if (problem) {
            // Drop the code; the next quote runs without it.
            setCouponError(problem);
            setCoupon(null);
          } else setQuote(null);
        });
    }, 350);
    return () => clearTimeout(timer);
  }, [
    fields.district,
    fields.area,
    fields.delivery,
    cart,
    token,
    requestQuote,
    coupon,
    copy,
    lang,
  ]);

  if (!cart || !items.length) {
    return (
      <div className="space-y-6 py-10">
        <p className="font-display text-3xl font-medium">{c.emptyCart}</p>
        <ButtonLink href={href(lang, '/shop')} variant="outline">
          {copy.cart.keepBrowsing}
        </ButtonLink>
      </div>
    );
  }

  const set = (key: keyof Fields) => (e: { target: { value: string } }) =>
    key === 'line' || key === 'landmark'
      ? setAddress({ [key]: e.target.value })
      : setFields((f) => ({ ...f, [key]: e.target.value }));
  const advanceMethod = method === 'BKASH_MANUAL' || method === 'NAGAD_MANUAL';
  const instructions =
    method === 'BKASH_MANUAL'
      ? quote?.paymentInstructions.bkash
      : method === 'NAGAD_MANUAL'
        ? quote?.paymentInstructions.nagad
        : undefined;

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    if (fields.name.trim().length < 2) next.name = c.errors.required;
    if (!normalizePhone(fields.phone)) next.phone = c.errors.phone;
    if (fields.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim()))
      next.email = c.errors.email;
    if (!fields.division) next.division = c.errors.required;
    if (!fields.district) next.district = c.errors.required;
    if (!fields.area) next.area = c.errors.area;
    if (fields.line.trim().length < 5) next.line = c.errors.line;
    if (advanceMethod && !normalizeTrxId(fields.trxId)) next.trxId = c.errors.trxRequired;
    if (!turnstileToken) next.turnstile = c.errors.turnstile;
    return next;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) focusFirstInvalid(e.currentTarget as HTMLFormElement);
    if (Object.keys(found).length || !method || !quote || !token) return;

    const { sessionId, utm } = visitor();
    const body = {
      customer: {
        name: fields.name.trim(),
        phone: normalizePhone(fields.phone) ?? fields.phone,
        email: fields.email.trim() || null,
      },
      lang,
      address: {
        district: fields.district,
        area: fields.area,
        line: fields.line.trim(),
        delivery: fields.delivery,
        ...(fields.landmark.trim() ? { landmark: fields.landmark.trim() } : {}),
        ...(fields.label ? { label: fields.label } : {}),
        ...(fields.note.trim() ? { note: fields.note.trim() } : {}),
      },
      paymentMethod: method,
      ...(quote.coupon ? { couponCode: quote.coupon.code } : {}),
      ...(advanceMethod ? { trxId: normalizeTrxId(fields.trxId) ?? fields.trxId } : {}),
      ...(utm ? { utm } : {}),
      ...(sessionId ? { sessionId } : {}),
    };
    const payload = JSON.stringify(body);
    if (attempt.current?.payload !== payload) {
      attempt.current = { key: crypto.randomUUID(), payload };
    }

    try {
      const placed = await placeOrder({
        'idempotency-key': attempt.current.key,
        'x-cart-token': token,
        'cf-turnstile-response': turnstileToken,
        checkoutRequestDto: body,
      }).unwrap();
      dispatch(orderPlaced({ code: placed.orderCode, totalPaisa: placed.totals.totalPaisa }));
      dispatch(forgetCart());
      if (account && !chosen && saveNew && fields.delivery === 'HOME') {
        // Best effort: a failed save never blocks the placed order.
        void authed('/v1/me/addresses', {
          method: 'POST',
          body: JSON.stringify({
            recipientName: fields.name.trim(),
            phone: normalizePhone(fields.phone) ?? fields.phone,
            district: fields.district,
            area: fields.area,
            line: fields.line.trim(),
            landmark: fields.landmark.trim() || null,
            label: fields.label || null,
          }),
        }).catch(() => undefined);
      }
      router.push(href(lang, `/order/${placed.orderCode}`));
    } catch (error) {
      setFormError(checkoutErrorText(toApiError(error), c.errors));
      // Turnstile tokens are single-use.
      setTurnstileToken('');
      setTurnstileKey((k) => k + 1);
    }
  }

  const field = (key: keyof Fields, label: string, props: React.ComponentProps<'input'> = {}) => (
    <Field id={`f-${key}`} label={label} error={errors[key]}>
      <Input
        id={`f-${key}`}
        name={key}
        value={fields[key]}
        onChange={set(key)}
        aria-invalid={!!errors[key]}
        {...props}
      />
    </Field>
  );
  // Cash on delivery takes no advance, even on a pre-order: everything is paid on delivery.
  const payNow = quote && method !== 'COD' ? quote.advanceRequiredPaisa : 0;
  const payLater = quote ? quote.totalPaisa - payNow : 0;
  const section = (n: number, title: string) => (
    <legend className="mb-6 flex items-baseline gap-4">
      <span className="font-display text-2xl font-medium italic text-walnut">
        {formatNumber(n, lang)}
      </span>
      <span className="font-display text-3xl font-medium">{title}</span>
    </legend>
  );

  return (
    <form onSubmit={submit} noValidate className="grid gap-14 lg:grid-cols-[1.25fr_1fr] lg:gap-20">
      <div className="space-y-14">
        <fieldset className="space-y-6">
          {section(1, c.sections.details)}
          <div className="grid gap-6 sm:grid-cols-2">
            {field('name', c.fields.name, { autoComplete: 'name' })}
            {field('phone', c.fields.phone, {
              type: 'tel',
              inputMode: 'tel',
              autoComplete: 'tel',
              placeholder: '01XXXXXXXXX',
            })}
          </div>
          {field('email', c.fields.email, {
            type: 'email',
            inputMode: 'email',
            autoComplete: 'email',
          })}
        </fieldset>

        <fieldset className="space-y-6">
          {section(2, c.sections.address)}
          {saved.length ? (
            <div className="space-y-3">
              <p className="text-[0.74rem] font-medium uppercase tracking-[0.18em] text-ink/80 [:lang(bn)_&]:normal-case [:lang(bn)_&]:tracking-normal">
                {c.savedAddresses}
              </p>
              <div className="flex flex-wrap gap-2">
                {saved.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    aria-pressed={chosen === a.id}
                    onClick={() => applySaved(a)}
                    className="border border-line px-4 py-2.5 text-left text-sm transition hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper"
                  >
                    <span className="block font-medium">
                      {a.label === 'OFFICE'
                        ? c.fields.labelOffice
                        : a.label === 'HOME'
                          ? c.fields.labelHome
                          : a.recipientName}
                    </span>
                    <span className="block opacity-80">{a.line}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div
            role="radiogroup"
            aria-label={c.sections.address}
            className="grid gap-3 sm:grid-cols-2"
          >
            {(['HOME', 'PICKUP'] as const).map((d) => (
              <label
                key={d}
                className="flex cursor-pointer flex-col gap-1 border border-line bg-surface px-5 py-4 transition has-[:checked]:border-ink"
              >
                <span className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="delivery"
                    value={d}
                    checked={fields.delivery === d}
                    onChange={() => setFields((f) => ({ ...f, delivery: d }))}
                    className="accent-ink"
                  />
                  <span className="font-medium">{c.delivery[d]}</span>
                  {d === 'PICKUP' ? (
                    <span className="ml-auto text-sm text-walnut">{c.delivery.free}</span>
                  ) : null}
                </span>
                <span className="pl-7 text-sm text-ink/75">
                  {d === 'HOME' ? c.delivery.homeText : c.delivery.pickupText}
                </span>
              </label>
            ))}
          </div>
          <AreaSelects
            lang={lang}
            districts={districts}
            value={{ division: fields.division, district: fields.district, area: fields.area }}
            onChange={setAddress}
            labels={{
              division: c.fields.division,
              district: c.fields.district,
              area: c.fields.area,
              choose: c.fields.choose,
            }}
            errors={errors}
          />
          {field('line', c.fields.line, { autoComplete: 'street-address' })}
          <div className="grid gap-6 sm:grid-cols-2">
            {field('landmark', c.fields.landmark)}
            <fieldset>
              <legend className="mb-2 text-[0.74rem] font-medium uppercase tracking-[0.18em] text-ink/80 [:lang(bn)_&]:normal-case [:lang(bn)_&]:tracking-normal">
                {c.fields.label}
              </legend>
              <div className="flex gap-3">
                {(['HOME', 'OFFICE'] as const).map((l) => (
                  <label
                    key={l}
                    className="flex cursor-pointer items-center gap-2 border border-line px-4 py-2.5 text-sm transition has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-paper"
                  >
                    <input
                      type="radio"
                      name="label"
                      value={l}
                      checked={fields.label === l}
                      onChange={() => setFields((f) => ({ ...f, label: l }))}
                      className="sr-only"
                    />
                    {l === 'HOME' ? c.fields.labelHome : c.fields.labelOffice}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          {field('note', c.fields.note)}
          {account && !chosen && fields.delivery === 'HOME' ? (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={saveNew}
                onChange={(e) => setSaveNew(e.target.checked)}
                className="accent-ink"
              />
              {c.saveForLater}
            </label>
          ) : null}
        </fieldset>

        <fieldset className="space-y-6">
          {section(3, c.sections.payment)}
          {!quote ? (
            <p className="text-sm text-stone">{c.feePending}</p>
          ) : !quote.allowedPaymentMethods.length ? (
            <p role="alert" className="bg-danger/10 p-4 text-sm text-danger">
              <CopyText>{c.errors.generic}</CopyText>
            </p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {quote.allowedPaymentMethods.map((m) => (
                  <label
                    key={m}
                    className="flex cursor-pointer items-center gap-3 border border-line bg-surface px-5 py-4 transition has-[:checked]:border-ink"
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={m}
                      checked={method === m}
                      onChange={() => setMethod(m)}
                      className="accent-ink"
                    />
                    <span>{c.methods[m]}</span>
                  </label>
                ))}
              </div>
              {advanceMethod && instructions ? (
                <div className="space-y-5 border-l-2 border-amber bg-glow/25 px-6 py-5">
                  <p className="text-xs font-medium uppercase tracking-eyebrow text-walnut [:lang(bn)_&]:text-sm [:lang(bn)_&]:tracking-normal">
                    {c.advanceHeading}
                  </p>
                  <p data-testid="advance-instructions" className="leading-relaxed">
                    <CopyText>
                      {fill(c.advanceText, {
                        amount: formatTaka(quote.advanceRequiredPaisa, lang),
                        number: instructions.number,
                      })}
                    </CopyText>
                  </p>
                  <CopyNumber number={instructions.number} copy={c} />
                  {field('trxId', c.trxId, { autoComplete: 'off', autoCapitalize: 'characters' })}
                </div>
              ) : null}
              {method === 'COD' ? <p className="text-sm text-stone">{c.codText}</p> : null}
            </>
          )}
        </fieldset>
      </div>

      <aside className="h-fit space-y-6 bg-cream p-6 sm:p-8 lg:sticky lg:top-28">
        <h2 className="font-display text-3xl font-medium">{c.sections.summary}</h2>
        <ul className="space-y-4 border-b border-line pb-6">
          {items.map((item) => (
            <li key={item.variantId} className="flex items-center gap-4">
              <LinePhoto
                photos={copy.photos}
                slug={item.productSlug}
                sizes="64px"
                className="h-20 w-16"
              />
              <div className="flex-1 text-sm">
                <p className="font-display text-lg font-medium leading-tight">
                  {(item.productSlug && copy.products[item.productSlug]?.name) ??
                    (lang === 'bn' ? item.nameBn : item.nameEn)}
                </p>
                <p className="text-stone">
                  {Object.values(item.options)
                    .filter((v): v is string => typeof v === 'string')
                    .map((v) => copy.product.variants[v] ?? v)
                    .join(', ')}{' '}
                  × {formatNumber(item.qty, lang)}
                </p>
              </div>
              <p className="text-sm">
                {item.lineTotalPaisa === null ? '' : formatTaka(item.lineTotalPaisa, lang)}
              </p>
            </li>
          ))}
        </ul>
        <div className="border-b border-line pb-6">
          {coupon ? (
            <div className="flex items-center justify-between gap-3 text-sm">
              <p data-testid="coupon-applied">
                {fill(copy.offers.coupon.applied, { code: coupon })}
              </p>
              <button
                type="button"
                onClick={() => {
                  setCoupon(null);
                  setCouponInput('');
                }}
                className="text-stone underline underline-offset-4 hover:text-ink"
              >
                {copy.offers.coupon.remove}
              </button>
            </div>
          ) : (
            <Field id="f-coupon" label={copy.offers.coupon.label} error={couponError ?? undefined}>
              <div className="flex gap-2">
                <Input
                  id="f-coupon"
                  name="coupon"
                  value={couponInput}
                  placeholder={copy.offers.coupon.placeholder}
                  autoComplete="off"
                  autoCapitalize="characters"
                  onChange={(e) => setCouponInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    e.preventDefault();
                    const code = normalizeCoupon(couponInput);
                    if (code.length >= 3) {
                      setCouponError(null);
                      setCoupon(code);
                    }
                  }}
                  className="min-w-0 flex-1 uppercase"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0"
                  disabled={normalizeCoupon(couponInput).length < 3}
                  onClick={() => {
                    setCouponError(null);
                    setCoupon(normalizeCoupon(couponInput));
                  }}
                >
                  {copy.offers.coupon.apply}
                </Button>
              </div>
            </Field>
          )}
        </div>
        <dl className="space-y-3 text-sm" data-testid="summary">
          <div className="flex justify-between">
            <dt className="text-stone">{c.summary.items}</dt>
            <dd>{formatTaka(quote?.subtotalPaisa ?? cart.subtotalPaisa, lang)}</dd>
          </div>
          {quote?.coupon && quote.discountPaisa > 0 ? (
            <div className="flex justify-between text-sale">
              <dt>{fill(copy.offers.coupon.discount, { code: quote.coupon.code })}</dt>
              <dd data-testid="discount">−{formatTaka(quote.discountPaisa, lang)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between">
            <dt className="text-stone">{c.summary.delivery}</dt>
            <dd>{quote ? formatTaka(quote.shippingFeePaisa, lang) : '—'}</dd>
          </div>
          <div className="flex items-baseline justify-between border-t border-line pt-4">
            <dt className="text-xs uppercase tracking-eyebrow">{c.summary.total}</dt>
            <dd data-testid="total" className="font-display text-3xl font-medium">
              {quote ? formatTaka(quote.totalPaisa, lang) : '—'}
            </dd>
          </div>
          {quote && quote.advanceRequiredPaisa > 0 ? (
            <>
              {payNow > 0 ? (
                <div className="flex justify-between font-medium">
                  <dt>{c.summary.payNow}</dt>
                  <dd data-testid="pay-now">{formatTaka(payNow, lang)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between text-stone">
                <dt>{c.summary.payOnDelivery}</dt>
                <dd data-testid="pay-later">{formatTaka(payLater, lang)}</dd>
              </div>
            </>
          ) : null}
        </dl>
        <Turnstile key={turnstileKey} lang={lang} onToken={setTurnstileToken} />
        {errors.turnstile ? <p className="text-sm text-danger">{errors.turnstile}</p> : null}
        {formError ? (
          <p role="alert" className="bg-danger/10 p-4 text-sm text-danger">
            <CopyText>{formError}</CopyText>
          </p>
        ) : null}
        <FormNotice
          lang={lang}
          text={copy.checkout.privacyNotice.order}
          link={copy.checkout.privacyNotice.link}
        />
        <Button type="submit" size="lg" disabled={sending || !quote} className="w-full">
          {sending ? c.sending : c.placeOrder}
        </Button>
      </aside>
    </form>
  );
}

/** The receiving number with a one-tap copy, so nobody has to retype it in the bKash app. */
function CopyNumber({ number, copy }: { number: string; copy: Copy['checkout'] }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-xl font-medium tracking-wide tabular-nums">{number}</span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-live="polite"
        onClick={() => {
          void navigator.clipboard
            ?.writeText(number)
            .then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            })
            .catch(() => undefined);
        }}
      >
        {copied ? copy.copied : copy.copyNumber}
      </Button>
    </div>
  );
}

/**
 * Guests can order with name and phone (ADR 0023); a signed-in customer's form starts with the
 * account's details and the order is linked to the account.
 */
export function CheckoutForm(props: Omit<Parameters<typeof CheckoutFormInner>[0], 'account'>) {
  const state = useCustomer();
  const pathname = usePathname();
  const g = props.copy.checkout.accountGate;
  if (state.status === 'loading')
    return (
      <div className="space-y-5" aria-busy="true">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-2/3" />
      </div>
    );
  if (state.status === 'signedOut')
    return (
      <>
        <p className="mb-8 text-sm text-stone" data-testid="guest-hint">
          {g.guest}{' '}
          <Link
            href={`${href(props.lang, '/account/login')}?next=${encodeURIComponent(pathname)}`}
            className="text-ink underline underline-offset-4"
          >
            {g.guestSignIn}
          </Link>
        </p>
        <CheckoutFormInner {...props} />
      </>
    );
  const c = state.customer;
  return (
    <CheckoutFormInner
      {...props}
      account={{ name: c.name ?? '', phone: c.phone.replace(/^\+88/, ''), email: c.email ?? '' }}
    />
  );
}
