import Image from 'next/image';
import { SAMPLE } from '@/content/sample-images';
import { type Locale } from '@/i18n/config';
import { type Dictionary } from '@/i18n/dictionaries/en';
import { formatNumber } from '@/i18n/format';
import { CopyText } from '@/shared/ui/copy-text';
import { Container, Eyebrow, Heading, Lead } from '@/shared/ui/typography';
import { SplitText } from '@/shared/ui/split-text';

/**
 * The making: a full-bleed workshop photograph with a paper card stepping over its lower edge,
 * then how pre-order works as three steps laid out across the page on one hairline.
 */
export function Craft({ dict, lang }: { dict: Dictionary; lang: Locale }) {
  const l = dict.landing;
  return (
    <section id="craft" className="scroll-mt-24 bg-cream pb-14 sm:pb-32">
      <div className="media-reveal depth relative h-[62svh] min-h-[420px] overflow-clip bg-sand lg:h-[88svh] lg:max-h-[920px]">
        <Image
          src={SAMPLE.craft.src}
          alt=""
          fill
          sizes="100vw"
          className="object-cover object-[center_40%]"
        />
      </div>

      <Container>
        {/* The card overlaps the photo's lower edge. */}
        <div className="reveal relative -mt-28 ml-auto max-w-[40rem] bg-paper p-6 shadow-[0_40px_80px_-40px_rgba(43,30,25,0.35)] sm:-mt-40 sm:p-12 lg:-mt-64 lg:mr-10 lg:p-16">
          <Eyebrow className="mb-6">{l.craftEyebrow}</Eyebrow>
          <Heading level="h1">
            <SplitText text={l.craftHeading} />
          </Heading>
          <Lead className="mt-6 max-w-md">{l.craftText}</Lead>
        </div>

        <div className="mt-8 sm:mt-28">
          <Eyebrow className="reveal mb-10">{l.processEyebrow}</Eyebrow>
          <ol className="divide-y divide-ink/15 border-y border-ink/15 md:grid md:grid-cols-3 md:gap-10 md:divide-y-0 md:border-b-0 md:border-t-ink/20">
            {l.steps.map((step, i) => (
              <li
                key={step.title}
                className="reveal relative flex gap-5 py-6 md:block md:py-0 md:pt-10"
              >
                <span
                  aria-hidden
                  className="absolute -top-[5px] left-0 hidden size-[9px] rounded-full border border-walnut bg-cream md:block"
                />
                <span
                  aria-hidden
                  className="grid size-10 shrink-0 place-items-center rounded-full border border-walnut/60 font-display text-xl text-walnut md:hidden"
                >
                  {formatNumber(i + 1, lang)}
                </span>
                <span aria-hidden className="hidden h-px w-8 bg-walnut md:block" />
                <div>
                  <p className="font-display text-2xl font-medium md:mt-6 md:text-[1.75rem]">
                    {step.title}
                  </p>
                  <p className="mt-1.5 max-w-xs text-[0.95rem] leading-relaxed text-pretty text-ink/75 md:mt-2 md:text-sm">
                    <CopyText>{step.text}</CopyText>
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Container>
    </section>
  );
}
