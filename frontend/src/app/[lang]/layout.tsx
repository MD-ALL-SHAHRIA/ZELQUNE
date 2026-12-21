import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, Jost } from 'next/font/google';
import { notFound } from 'next/navigation';
import { env } from '@/config/env';
import { isLocale, LOCALES } from '@/i18n/config';
import { getDictionary } from '@/i18n';
import { jsonForScript, siteJsonLd } from '@/shared/lib/json-ld';
import { SITE_URL } from '@/shared/lib/site';
import { BanglaDisplayFont } from '@/features/layout/bangla-display-font';
import { BootScript } from '@/features/layout/boot-script';
import { THEME_KEY } from '@/features/layout/theme';
import { IntroCurtain } from '@/features/layout/intro-curtain';
import { StoreProvider } from '@/store/provider';
import '../globals.css';

// Cormorant Garamond, the owner's chosen face (the logo's lettering): headings, the wordmark and
// the hero, set a touch heavier (500/600) than the original light cut.
const wordmark = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-cormorant-wordmark',
  display: 'swap',
});
// The hero is set entirely in the logo's face; its italic for the gold words (below the fold of
// the critical path: not preloaded).
const wordmarkItalic = Cormorant_Garamond({
  subsets: ['latin'],
  weight: '500',
  style: 'italic',
  variable: '--font-cormorant-italic',
  display: 'swap',
  preload: false,
});
const jost = Jost({
  subsets: ['latin'],
  weight: ['300', '400', '500'],
  variable: '--font-jost',
  display: 'swap',
});

/**
 * Bangla text face (Hind Siliguri), above the fold on every /bn page. Tiro Bangla (display) is
 * loaded after the page by <BanglaDisplayFont />.
 */
const BANGLA_FONTS = ['/fonts/hind-siliguri-400-bengali.woff2'];

/** Night is the default (set on <html> by the server); day only when the visitor chose it
 * (theme-toggle.tsx). */
const THEME_SCRIPT = `try{if(localStorage.getItem('${THEME_KEY}')==='light')delete document.documentElement.dataset.theme}catch(e){}`;

/** First visit of a session: the intro curtain (features/layout/intro-curtain.tsx). Skipped for
    reduced motion and automated browsers. */
const INTRO_SCRIPT = `try{if(!sessionStorage.getItem('zq-intro')&&!navigator.webdriver&&!matchMedia('(prefers-reduced-motion: reduce)').matches){document.documentElement.classList.add('intro');sessionStorage.setItem('zq-intro','1')}}catch(e){}`;

/** Pages without their own description fall back to the brand's SEO line. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const dict = isLocale(lang) ? getDictionary(lang) : null;
  return {
    metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
    ...(dict ? { description: dict.brand.seoDescription } : {}),
    // Ownership on every page, and a request not to use our photos and words for AI training
    // (honoured by the crawlers that support "noai"/"noimageai").
    other: {
      copyright: dict?.footer.copyright ?? '© Zelqune',
      robots: 'noai, noimageai',
    },
  };
}

export const viewport: Viewport = {
  themeColor: '#14110F',
  width: 'device-width',
  initialScale: 1,
};

export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export default async function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <html
      lang={lang}
      data-theme="dark"
      suppressHydrationWarning
      className={`${wordmark.variable} ${wordmarkItalic.variable} ${jost.variable}`}
    >
      <head>
        {/* The visitor's saved theme, applied before the first paint (no flash), and the
            first-visit intro flag. */}
        <BootScript code={THEME_SCRIPT + INTRO_SCRIPT} />
        {/* Sample photos come from Unsplash's CDN until real product photos exist. */}
        <link rel="preconnect" href="https://images.unsplash.com" crossOrigin="anonymous" />
        {lang === 'bn'
          ? BANGLA_FONTS.map((href) => (
              <link
                key={href}
                rel="preload"
                as="font"
                type="font/woff2"
                href={href}
                crossOrigin="anonymous"
              />
            ))
          : null}
      </head>
      <body className="min-h-dvh text-ink">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonForScript(
              siteJsonLd(SITE_URL, 'Zelqune', getDictionary(lang).brand.seoDescription),
            ),
          }}
        />
        {lang === 'bn' ? <BanglaDisplayFont /> : null}
        <IntroCurtain />
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
