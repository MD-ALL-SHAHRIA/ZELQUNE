'use client';

import dynamic from 'next/dynamic';
import { Rotate3d } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/shared/lib/cn';
import { MODELS_VERSION } from './models';
import type { PieceSize, View3dCopy } from './view3d-dialog';

const load = () => import('./view3d-dialog');
const View3dDialog = dynamic(load, { ssr: false });

/**
 * Gets the 3D view ready once the page has settled, so it opens at once: its code for everyone, the
 * piece only on a fast connection. A visitor who saves data downloads nothing before asking.
 */
function useWarm3d(slug: string) {
  useEffect(() => {
    const { connection } = navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    };
    if (connection?.saveData || /2g/.test(connection?.effectiveType ?? '')) return;
    const warm = () => {
      void load().catch(() => undefined);
      void import('./studio').catch(() => undefined);
      if (connection?.effectiveType === '4g')
        void fetch(`/models/${slug}.glb?v=${MODELS_VERSION}`, { priority: 'low' })
          .then((r) => r.arrayBuffer())
          .catch(() => undefined);
    };
    const wait = setTimeout(() => {
      if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 4000 });
      else warm();
    }, 2500);
    return () => clearTimeout(wait);
  }, [slug]);
}

/** "View in 3D": sits on the product photo. */
export function View3dButton({
  slug,
  name,
  copy,
  size,
  className,
}: {
  slug: string;
  name: string;
  copy: View3dCopy;
  size: PieceSize;
  className?: string;
}) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  useWarm3d(slug);
  return (
    <>
      <button
        type="button"
        data-testid="view-3d"
        onPointerEnter={() => void load()}
        onFocus={() => void load()}
        onClick={(e) => {
          const shown = e.currentTarget.parentElement?.querySelector('img');
          setPhoto(shown?.currentSrc || null);
          setMounted(true);
          setOpen(true);
        }}
        className={cn(
          'tone-dark flex h-12 items-center gap-2.5 bg-night/90 pl-4 pr-5 text-sm font-medium text-ivory shadow-[0_14px_34px_-14px_rgba(43,30,25,0.55)] ring-1 ring-ivory/20 transition-colors hover:bg-walnut',
          className,
        )}
      >
        <Rotate3d aria-hidden strokeWidth={1.3} className="size-5 text-amber" />
        {copy.text.open}
      </button>
      {mounted ? (
        <View3dDialog
          open={open}
          onOpenChange={setOpen}
          slug={slug}
          name={name}
          copy={copy}
          size={size}
          photo={photo}
        />
      ) : null}
    </>
  );
}
