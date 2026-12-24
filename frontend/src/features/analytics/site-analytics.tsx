'use client';

import { usePathname } from 'next/navigation';
import Script from 'next/script';
import { useEffect, useSyncExternalStore } from 'react';
import { env } from '@/config/env';
import {
  consentSnapshot,
  SERVER_SNAPSHOT,
  subscribeConsent,
} from '@/features/consent/consent-store';
import { parseConsent } from '@/shared/lib/consent';
import { useAppDispatch } from '@/store/hooks';
import { pageViewed } from './events';

/**
 * Page views (first and on client navigation) and the Meta Pixel script: only with the env flag AND the
 * visitor's marketing consent (never before a "yes"; a later "no" reloads the page without it).
 */
export function SiteAnalytics() {
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const raw = useSyncExternalStore(subscribeConsent, consentSnapshot, () => SERVER_SNAPSHOT);
  const marketing = raw !== SERVER_SNAPSHOT && parseConsent(raw)?.marketing === true;
  // Also runs when the visitor says yes, so the page they are on counts.
  useEffect(() => {
    if (marketing) dispatch(pageViewed({ path: pathname }));
  }, [pathname, marketing, dispatch]);

  if (!env.NEXT_PUBLIC_META_PIXEL_ID || !marketing) return null;
  return (
    <Script
      id="meta-pixel"
      src="https://connect.facebook.net/en_US/fbevents.js"
      strategy="lazyOnload"
    />
  );
}
