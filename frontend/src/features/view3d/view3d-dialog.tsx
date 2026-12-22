'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { Layers, Lightbulb, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { type Dictionary } from '@/i18n/dictionaries/en';
import { cn } from '@/shared/lib/cn';
import { MODELS } from './models';
import type { Studio } from './studio';

export interface View3dCopy {
  text: Dictionary['premium']['view3d'];
  close: string;
}

/** Arrow keys turn, + and - zoom. */
const KEYS: Record<string, (s: Studio) => void> = {
  ArrowLeft: (s) => s.turn(-0.2, 0),
  ArrowRight: (s) => s.turn(0.2, 0),
  ArrowUp: (s) => s.turn(0, -0.12),
  ArrowDown: (s) => s.turn(0, 0.12),
  '+': (s) => s.zoom(0.88),
  '=': (s) => s.zoom(0.88),
  '-': (s) => s.zoom(1.14),
};

/** Full-screen 3D view of one piece, with a light switch for lamps and a "watch it print" run. */
export default function View3dDialog({
  open,
  onOpenChange,
  slug,
  name,
  copy,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  slug: string;
  name: string;
  copy: View3dCopy;
}) {
  const t = copy.text;
  const model = MODELS[slug];
  const lamp = model?.bulb !== undefined;
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const studio = useRef<Studio | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [progress, setProgress] = useState(0);
  const [lit, setLit] = useState(false);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (!host || !model) return;
    let gone = false;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    void import('./studio')
      .then(({ createStudio }) =>
        createStudio(host, `/models/${slug}.glb`, model, {
          lit: false,
          still,
          onProgress: (share) => !gone && setProgress(Math.min(1, share)),
        }),
      )
      .then(
        (s) => {
          if (gone) return s.dispose();
          studio.current = s;
          setState('ready');
        },
        () => !gone && setState('failed'),
      );
    return () => {
      gone = true;
      studio.current?.dispose();
      studio.current = null;
      setState('loading');
      setProgress(0);
      setLit(false);
      setPrinting(false);
    };
  }, [host, model, slug]);

  const light = (on: boolean) => {
    setLit(on);
    studio.current?.setLit(on);
  };
  const chip =
    'flex h-12 flex-1 items-center justify-center gap-2.5 border px-4 text-sm font-medium transition-colors disabled:opacity-50 sm:flex-none sm:px-7';

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          data-testid="view-3d-dialog"
          data-state3d={state}
          className={cn(
            'fixed inset-0 z-50 flex flex-col outline-none transition-colors duration-700 motion-safe:data-[state=open]:animate-[fade-in_300ms_ease-out]',
            lit ? 'bg-[#17100c] text-[#f6eee2]' : 'bg-[#e9dfd0] text-[#3b2922]',
          )}
        >
          <div
            aria-hidden
            className={cn(
              'pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#f8f2e8,#e3d6c3_75%)] transition-opacity duration-700',
              lit && 'opacity-0',
            )}
          />
          <div className="relative z-10 flex items-center justify-between gap-4 py-3 pl-5 pr-3 md:px-10 md:py-5">
            <Dialog.Title className="font-display text-2xl font-medium leading-tight">
              {name}
            </Dialog.Title>
            <Dialog.Close
              aria-label={copy.close}
              className="grid size-12 shrink-0 place-items-center"
            >
              <X aria-hidden strokeWidth={1.3} className="size-6" />
            </Dialog.Close>
          </div>

          <div
            role="group"
            tabIndex={0}
            aria-label={`${name}. ${t.keys}`}
            onKeyDown={(e) => {
              const act = KEYS[e.key];
              if (!act || !studio.current) return;
              e.preventDefault();
              act(studio.current);
            }}
            className="relative min-h-0 flex-1 cursor-grab focus-visible:outline-2 focus-visible:-outline-offset-4 active:cursor-grabbing"
          >
            <div
              ref={setHost}
              className={cn(
                'absolute inset-0 transition-opacity duration-700',
                state === 'ready' ? 'opacity-100' : 'opacity-0',
              )}
            />
            {state !== 'ready' ? (
              <div
                role="status"
                className="absolute inset-0 grid place-items-center px-8 text-center"
              >
                {state === 'failed' ? (
                  <p className="max-w-xs leading-relaxed">{t.failed}</p>
                ) : (
                  <div className="w-44 space-y-4">
                    <p className="text-sm">{t.loading}</p>
                    <div aria-hidden className="h-0.5 bg-current/15">
                      <div
                        className="h-full origin-left bg-current transition-transform duration-300"
                        style={{ transform: `scaleX(${Math.max(0.04, progress)})` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {state !== 'failed' ? (
            <div className="relative z-10 space-y-3 px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pt-2 text-center md:pb-8">
              <p className="text-sm opacity-75">{t.hint}</p>
              <div className="mx-auto flex max-w-md justify-center gap-3">
                {lamp ? (
                  <button
                    type="button"
                    aria-pressed={lit}
                    disabled={state !== 'ready' || printing}
                    onClick={() => light(!lit)}
                    className={cn(
                      chip,
                      lit
                        ? 'border-[#f2c58a] bg-[#f2c58a] text-[#2b1c14]'
                        : 'border-current/40 hover:bg-current/5',
                    )}
                  >
                    <Lightbulb aria-hidden strokeWidth={1.4} className="size-5" />
                    {lit ? t.lightOff : t.lightOn}
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={state !== 'ready' || printing}
                  onClick={() => {
                    light(false);
                    setPrinting(true);
                    studio.current?.print(() => setPrinting(false));
                  }}
                  className={cn(chip, 'border-current/40 hover:bg-current/5')}
                >
                  <Layers aria-hidden strokeWidth={1.4} className="size-5" />
                  {printing ? t.printing : t.print}
                </button>
              </div>
            </div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
