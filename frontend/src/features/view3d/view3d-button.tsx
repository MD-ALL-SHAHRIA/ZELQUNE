'use client';

import dynamic from 'next/dynamic';
import { Rotate3d } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/shared/lib/cn';
import type { PieceSize, View3dCopy } from './view3d-dialog';

// three.js and the model download only when the visitor asks (the code is warmed on touch).
const load = () => import('./view3d-dialog');
const View3dDialog = dynamic(load, { ssr: false });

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
  return (
    <>
      <button
        type="button"
        data-testid="view-3d"
        onPointerEnter={() => void load()}
        onFocus={() => void load()}
        onClick={() => {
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
        />
      ) : null}
    </>
  );
}
