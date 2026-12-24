'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { Layers, Lightbulb, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { type Dictionary } from '@/i18n/dictionaries/en';
import { cn } from '@/shared/lib/cn';
import { HomeLink } from './home-link';
import { MODELS, MODELS_VERSION } from './models';
import type { Measure, Place, Studio, View } from './studio';

export interface View3dCopy {
  text: Dictionary['premium']['view3d'];
  close: string;
}

/** The piece's real size as the shop lists it, already written out ("25 cm"). */
export interface PieceSize {
  height: string | null;
  width: string | null;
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

const startsLit = (lamp: boolean) => lamp && document.documentElement.dataset.theme === 'dark';

const VIEWS: View[] = ['whole', 'close', 'above', 'size'];

/**
 * Full-screen 3D studio for one piece: set views, a light switch for lamps and a "watch it print"
 * run. On the Night theme a lamp opens in a dark room and comes on.
 */
export default function View3dDialog({
  open,
  onOpenChange,
  slug,
  name,
  copy,
  size,
  photo,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  slug: string;
  name: string;
  copy: View3dCopy;
  size: PieceSize;
  /** The photo already on the page, shown until the 3D view is ready. */
  photo: string | null;
}) {
  const t = copy.text;
  const model = MODELS[slug];
  const lamp = model?.bulb !== undefined;
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const studio = useRef<Studio | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [progress, setProgress] = useState(0);
  const [lit, setLit] = useState(() => startsLit(lamp));
  const [place, setPlace] = useState<Place | null>(null);
  const [view, setView] = useState<View | null>('whole');
  const [printing, setPrinting] = useState(false);
  const [lines, setLines] = useState<Measure | null>(null);

  useEffect(() => {
    if (!host || !model) return;
    let gone = false;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    void import('./studio')
      .then(({ createStudio }) =>
        createStudio(host, `/models/${slug}.glb?v=${MODELS_VERSION}`, model, {
          lit: startsLit(lamp),
          still,
          inset: { top: 64, bottom: 168 },
          onGrab: () => setView(null),
          onMeasure: (at) => !gone && setLines(at),
          onProgress: (share) => !gone && setProgress(Math.min(1, share)),
        }),
      )
      .then(
        (s) => {
          if (gone) return s.dispose();
          studio.current = s;
          setPlace(s.hasRoom ? 'room' : null);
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
      setLit(startsLit(lamp));
      setView('whole');
      setPlace(null);
      setPrinting(false);
    };
  }, [host, lamp, model, slug]);

  const light = (on: boolean) => {
    setLit(on);
    studio.current?.setLit(on);
  };
  const names: Record<View, string> = {
    whole: t.viewWhole,
    close: t.viewClose,
    above: t.viewAbove,
    size: t.viewSize,
  };
  const ready = state === 'ready';
  // Over a photo-like room the words are light on a soft dark edge, day and night.
  const dark = lit || place === 'room';
  const plain = view === 'whole' || view === 'size';
  const button =
    'flex h-12 flex-1 items-center justify-center gap-2.5 whitespace-nowrap px-4 text-sm font-medium ring-1 ring-inset transition-colors duration-300 disabled:opacity-50 sm:flex-none sm:px-8';
  const quiet = 'ring-current/35 hover:bg-current/8';

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          data-testid="view-3d-dialog"
          data-state3d={state}
          className={cn(
            'fixed inset-0 z-[65] flex flex-col justify-between overflow-hidden outline-none transition-colors duration-1000 motion-safe:data-[state=open]:animate-[fade-in_400ms_ease-out]',
            dark ? 'bg-[#140d09] text-[#f6eee2]' : 'bg-[#cbb59b] text-[#33221b]',
          )}
        >
          {/* Daylight on a plaster wall; at night it fades and only the lamp is left. */}
          <div
            aria-hidden
            className={cn(
              'pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_65%_at_42%_38%,#efe4d5,#dccab3_55%,#c2a98c)] transition-opacity duration-1000',
              dark && 'opacity-0',
            )}
          />

          {photo && state !== 'failed' ? (
            // eslint-disable-next-line @next/next/no-img-element -- the very file the page shows, so it is there at once
            <img
              src={photo}
              alt=""
              className={cn(
                'pointer-events-none absolute inset-0 size-full object-cover transition-opacity duration-700',
                ready ? 'opacity-0' : 'opacity-60',
              )}
            />
          ) : null}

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
            className="absolute inset-0 cursor-grab focus-visible:outline-2 focus-visible:-outline-offset-4 active:cursor-grabbing"
          >
            <div
              ref={setHost}
              className={cn(
                'absolute inset-0 transition-opacity duration-500 ease-out',
                ready ? 'opacity-100' : 'opacity-0',
              )}
            />
            {ready ? null : (
              <div
                role="status"
                className={cn(
                  'absolute inset-0 grid justify-items-center px-8 text-center',
                  state === 'failed' ? 'items-center' : 'items-end pb-24',
                )}
              >
                {state === 'failed' ? (
                  <p className="max-w-xs leading-relaxed">{t.failed}</p>
                ) : (
                  <div className="space-y-3 bg-[#140d09]/80 px-6 py-4 text-[#f6eee2]">
                    <p className="text-sm">{t.loading}</p>
                    <div aria-hidden className="h-px bg-current/20">
                      <div
                        className="h-full origin-left bg-current transition-transform duration-300"
                        style={{ transform: `scaleX(${Math.max(0.04, progress)})` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {lines ? <SizeLines at={lines} size={size} shown={view === 'size'} /> : null}

          {/* The title and the buttons stay readable when the piece fills the screen. */}
          <div
            aria-hidden
            className={cn(
              'pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b to-transparent transition-opacity duration-500',
              dark ? 'from-[#140d09]' : 'from-[#dfcfba]',
              place === 'room' ? 'h-52 via-[#140d09]/55 opacity-80' : 'h-28',
              place === 'room' ? '' : plain ? 'opacity-0' : 'opacity-100',
            )}
          />
          <div
            aria-hidden
            className={cn(
              'pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t to-transparent transition-opacity duration-500',
              dark ? 'from-[#140d09] via-[#140d09]/75' : 'from-[#c9b295] via-[#c9b295]/75',
              place === 'room' ? 'opacity-90' : plain ? 'opacity-0' : 'opacity-100',
            )}
          />

          <div className="pointer-events-none relative flex items-start justify-between gap-4 pl-5 pr-3 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] md:px-10 md:pt-6">
            <div>
              <Dialog.Title className="pt-1.5 font-display text-3xl font-medium leading-tight md:text-4xl">
                {name}
              </Dialog.Title>
              {place ? (
                <div className="-ml-2 flex">
                  {(['room', 'studio'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={place === p}
                      disabled={printing}
                      onClick={() => {
                        setPlace(p);
                        setView('whole');
                        studio.current?.setPlace(p);
                      }}
                      className={cn(
                        'pointer-events-auto h-11 whitespace-nowrap px-2 text-sm underline-offset-8 transition-opacity',
                        place === p
                          ? 'font-medium underline decoration-1'
                          : 'opacity-80 hover:opacity-100',
                      )}
                    >
                      {p === 'room' ? t.placeRoom : t.placeStudio}
                    </button>
                  ))}
                  <HomeLink slug={slug} name={name} text={t.placeHome} label={t.placeHomeLabel} />
                </div>
              ) : null}
            </div>
            <Dialog.Close
              aria-label={copy.close}
              className="pointer-events-auto grid size-12 shrink-0 place-items-center transition-opacity hover:opacity-70"
            >
              <X aria-hidden strokeWidth={1.3} className="size-7" />
            </Dialog.Close>
          </div>

          {state === 'failed' ? null : (
            <div
              className={cn(
                'pointer-events-none relative px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] transition-opacity duration-1000 md:pb-8',
                ready ? 'opacity-100' : 'opacity-0',
              )}
            >
              <p
                className={cn(
                  'pb-1 text-center text-sm transition-opacity duration-500',
                  view === 'whole' && !printing ? 'opacity-80' : 'opacity-0',
                )}
              >
                <span className="[@media(hover:hover)_and_(pointer:fine)]:hidden">{t.hint}</span>
                <span className="hidden [@media(hover:hover)_and_(pointer:fine)]:inline">
                  {t.hintMouse}
                </span>
              </p>
              <div className="mx-auto flex max-w-sm justify-center sm:gap-4">
                {VIEWS.filter((v) => v !== 'size' || size.height || size.width).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    disabled={!ready}
                    onClick={() => {
                      setView(v);
                      studio.current?.look(v);
                    }}
                    className={cn(
                      'pointer-events-auto h-12 flex-1 whitespace-nowrap px-2 text-sm underline-offset-8 transition-opacity duration-300 sm:flex-none sm:px-4',
                      view === v
                        ? 'font-medium underline decoration-1'
                        : 'opacity-80 hover:opacity-100',
                    )}
                  >
                    {names[v]}
                  </button>
                ))}
              </div>
              <div className="mx-auto flex max-w-md justify-center gap-3 pt-1">
                {lamp ? (
                  <button
                    type="button"
                    aria-pressed={lit}
                    disabled={!ready || printing}
                    onClick={() => light(!lit)}
                    className={cn(
                      button,
                      'pointer-events-auto',
                      lit
                        ? 'bg-[#f6eee2] text-[#2b1c14] ring-[#f6eee2] hover:bg-white'
                        : dark
                          ? quiet
                          : 'bg-[#33221b] text-[#f6eee2] ring-[#33221b] hover:bg-[#4a342a]',
                    )}
                  >
                    <Lightbulb aria-hidden strokeWidth={1.4} className="size-5" />
                    {lit ? t.lightOff : t.lightOn}
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={!ready || printing}
                  onClick={() => {
                    light(false);
                    setView('whole');
                    setPrinting(true);
                    studio.current?.look('whole');
                    studio.current?.print(() => setPrinting(false));
                  }}
                  className={cn(button, quiet, 'pointer-events-auto')}
                >
                  <Layers aria-hidden strokeWidth={1.4} className="size-5" />
                  {printing ? t.printing : t.print}
                </button>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Measuring lines beside and under the piece, with the shop's own sizes. */
function SizeLines({ at, size, shown }: { at: Measure; size: PieceSize; shown: boolean }) {
  const { side, foot } = at;
  const label = 'absolute whitespace-nowrap font-display text-lg font-medium sm:text-xl';
  return (
    <div
      data-testid="view-3d-size"
      className={cn(
        'pointer-events-none absolute inset-0 transition-opacity duration-500',
        shown ? 'opacity-100 delay-700' : 'opacity-0',
      )}
    >
      <svg aria-hidden className="absolute inset-0 size-full" fill="none" stroke="currentColor">
        {size.height ? (
          <path
            d={`M${side.x - 5} ${side.top}h10M${side.x} ${side.top}V${side.bottom}M${side.x - 5} ${side.bottom}h10`}
          />
        ) : null}
        {size.width ? (
          <path
            d={`M${foot.left} ${foot.y - 5}v10M${foot.left} ${foot.y}H${foot.right}M${foot.right} ${foot.y - 5}v10`}
          />
        ) : null}
      </svg>
      {size.height ? (
        <span
          className={cn(label, '-translate-y-1/2')}
          style={{ left: side.x + 9, top: (side.top + side.bottom) / 2 }}
        >
          {size.height}
        </span>
      ) : null}
      {size.width ? (
        <span
          className={cn(label, '-translate-x-1/2')}
          style={{ left: (foot.left + foot.right) / 2, top: foot.y + 8 }}
        >
          {size.width}
        </span>
      ) : null}
    </div>
  );
}
