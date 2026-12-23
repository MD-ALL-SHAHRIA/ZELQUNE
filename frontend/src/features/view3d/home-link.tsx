'use client';

import { Smartphone } from 'lucide-react';
import { useState } from 'react';
import { homeLink } from './home-url';

/** Opens the phone's own AR viewer, so the piece stands on the customer's own table. */
export function HomeLink({
  slug,
  name,
  text,
  label,
}: {
  slug: string;
  name: string;
  text: string;
  label: string;
}) {
  // The 3D window only ever opens in the browser, so the device can be asked right away.
  const [href] = useState(() =>
    homeLink(
      slug,
      name,
      new URL(location.href),
      navigator.userAgent,
      document.createElement('a').relList.supports('ar'),
    ),
  );
  if (!href) return null;
  return (
    <button
      type="button"
      aria-label={label}
      data-testid="view-3d-home"
      onClick={() => {
        // iPhones open their AR viewer only from a link that holds nothing but a picture.
        const link = document.createElement('a');
        link.rel = 'ar';
        link.href = href;
        link.append(document.createElement('img'));
        link.click();
      }}
      className="pointer-events-auto flex h-11 items-center whitespace-nowrap px-2 text-sm opacity-90 hover:opacity-100"
    >
      <Smartphone aria-hidden strokeWidth={1.4} className="mr-1.5 size-4 text-amber" />
      {text}
    </button>
  );
}
