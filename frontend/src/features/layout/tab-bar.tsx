'use client';

import { House, MessageCircle, PackageSearch, ShoppingBag, Store } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCart } from '@/features/cart/use-cart';
import { type Locale } from '@/i18n/config';
import { formatNumber } from '@/i18n/format';
import { cn } from '@/shared/lib/cn';
import { href } from '@/shared/lib/site';

const item =
  'relative flex h-15 w-full flex-col items-center justify-center gap-1 text-xs leading-none transition-colors [:lang(bn)_&]:text-[0.8rem]';
const icon = { 'aria-hidden': true, className: 'size-[1.35rem]', strokeWidth: 1.3 } as const;

/**
 * Phones and tablets: the pages a buyer needs, within reach of the thumb. The product page's buy
 * bar takes its place once it slides in, and checkout goes without it (one task, one button).
 */
export function TabBar({
  lang,
  copy,
  chat,
}: {
  lang: Locale;
  copy: { label: string; home: string; shop: string; cart: string; track: string };
  /** WhatsApp link; the tab is left out until a number is set. */
  chat: string | null;
}) {
  const pathname = usePathname();
  const { count, setOpen } = useCart();
  if (pathname.startsWith(href(lang, '/checkout'))) return null;
  const link = (to: string, label: string, glyph: React.ReactNode, active: boolean) => (
    <li className="flex-1">
      <Link
        href={to}
        aria-current={active ? 'page' : undefined}
        className={cn(item, active ? 'text-ink' : 'text-stone')}
      >
        {active ? <span aria-hidden className="absolute top-0 h-0.5 w-8 bg-walnut" /> : null}
        {glyph}
        {label}
      </Link>
    </li>
  );
  const home = href(lang);
  const inShop = ['/shop', '/category', '/products'].some((p) =>
    pathname.startsWith(href(lang, p)),
  );
  return (
    <nav
      aria-label={copy.label}
      data-tab-bar=""
      data-testid="tab-bar"
      className="no-print fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto flex max-w-xl px-1">
        {link(home, copy.home, <House {...icon} />, pathname === home)}
        {link(href(lang, '/shop'), copy.shop, <Store {...icon} />, inShop)}
        <li className="flex-1">
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
            className={cn(item, 'text-stone')}
          >
            <span className="relative">
              <ShoppingBag {...icon} />
              {count > 0 ? (
                <span className="absolute -right-2.5 -top-1.5 grid h-[1.1rem] min-w-[1.1rem] place-items-center rounded-full bg-walnut px-1 text-xs font-medium leading-none text-paper tabular-nums">
                  {formatNumber(count, lang)}
                </span>
              ) : null}
            </span>
            {copy.cart}
          </button>
        </li>
        {link(
          href(lang, '/track'),
          copy.track,
          <PackageSearch {...icon} />,
          pathname.startsWith(href(lang, '/track')),
        )}
        {chat ? (
          <li className="flex-1">
            <a
              href={chat}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(item, 'text-stone')}
            >
              <MessageCircle {...icon} />
              WhatsApp
            </a>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
