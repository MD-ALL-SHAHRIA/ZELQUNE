import { env } from '@/config/env';
import { readConsent } from '@/features/consent/consent-store';

type PixelEvent = 'PageView' | 'ViewContent' | 'AddToCart' | 'InitiateCheckout' | 'Purchase';

/** Meta's own stub: calls wait in `queue` until fbevents.js arrives and works through them. */
interface Fbq {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: Fbq;
  loaded: boolean;
  version: string;
}

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

function startPixel(id: string): Fbq {
  if (window.fbq) return window.fbq;
  const fbq = ((...args: unknown[]) => {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  }) as Fbq;
  Object.assign(fbq, { queue: [], push: fbq, loaded: true, version: '2.0' });
  window.fbq = fbq;
  window._fbq ??= fbq;
  // Meta's automatic events read button texts and forms: only the events named above are sent.
  fbq('set', 'autoConfig', false, id);
  fbq('init', id);
  return fbq;
}

/**
 * Meta Pixel event: a no-op unless NEXT_PUBLIC_META_PIXEL_ID is set and the visitor accepted
 * marketing cookies (the script only loads then, and earlier events wait for it). Never send names, phones or addresses.
 */
export function pixel(event: PixelEvent, params?: Record<string, unknown>): void {
  const id = env.NEXT_PUBLIC_META_PIXEL_ID;
  if (!id || !readConsent()?.marketing) return;
  startPixel(id)('track', event, params);
}

export const toTaka = (paisa: number) => Math.round(paisa) / 100;
