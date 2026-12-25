'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { buttonClass } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, errorMessage, type Schemas } from '@/lib/api';
import { cn } from '@/lib/cn';
import { ranges } from '@/lib/dates';
import { formatSignedTaka, formatTaka } from '@/lib/format';

type PL = Schemas['ProfitLossDto_Output'];

function Figure({
  sign,
  label,
  value,
  note,
  strong,
  loss,
}: {
  sign?: string;
  label: string;
  value: string;
  note: string;
  strong?: boolean;
  loss?: boolean;
}) {
  return (
    <div className="flex items-start gap-4 py-3 sm:py-0">
      {sign ? (
        <span aria-hidden className="w-4 pt-6 text-center text-2xl text-stone">
          {sign}
        </span>
      ) : null}
      <div className="min-w-0">
        <dt className="text-[0.8125rem] text-stone">{label}</dt>
        <dd
          className={cn(
            'mt-1 text-[2rem] leading-tight tracking-[-0.03em] tabular',
            loss ? 'text-danger' : 'text-ink',
            strong && 'font-semibold',
          )}
        >
          {value}
        </dd>
        <dd className="mt-0.5 text-xs text-stone">{note}</dd>
      </div>
    </div>
  );
}

/** Sales - product cost = profit for the last days, on the Overview. Render for the owner only. */
export function ProfitSummary({ days }: { days: number }) {
  const [pl, setPl] = useState<PL | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void api
      .GET('/v1/admin/reports/profit-loss', { params: { query: ranges(days).current } })
      .then(({ data, error }) => {
        if (!live) return;
        if (data) setPl(data);
        else setFailed(errorMessage(error));
      });
    return () => {
      live = false;
    };
  }, [days]);

  const missing = pl?.costOfGoods.missingCostSkus.length ?? 0;
  const extras = pl
    ? [
        pl.revenue.shippingIncomePaisa
          ? `Delivery charged to customers (${formatTaka(pl.revenue.shippingIncomePaisa)}) is not in this profit.`
          : '',
        pl.expenses.totalPaisa
          ? `After ads, rent and other expenses (${formatTaka(pl.expenses.totalPaisa)}), see Profit and loss.`
          : 'Ads, rent and courier bills are not taken off yet: add them in Expenses.',
      ].filter(Boolean)
    : [];

  return (
    <Card className="mb-4">
      <CardHeader
        title="Your profit"
        description="Only you can see this"
        action={
          <Link href="/finance" className={buttonClass('secondary', 'sm')}>
            Profit and loss
          </Link>
        }
      />
      <CardBody>
        {failed ? (
          <p role="alert" className="text-sm text-danger">
            {failed}
          </p>
        ) : pl ? (
          <>
            <dl className="grid divide-y divide-line sm:grid-cols-3 sm:divide-y-0">
              <Figure
                label="Product sales"
                value={formatTaka(pl.revenue.netSalesPaisa)}
                note={
                  pl.revenue.discountsPaisa ? 'after coupons' : 'what customers paid for products'
                }
              />
              <Figure
                sign="−"
                label="Product cost"
                value={formatTaka(pl.costOfGoods.totalPaisa)}
                note="filament, parts, packing, labour"
              />
              <Figure
                sign="="
                label="Your profit"
                value={formatSignedTaka(pl.grossProfitPaisa)}
                note={`${pl.grossMarginPercent}% of sales`}
                strong
                loss={pl.grossProfitPaisa < 0}
              />
            </dl>
            {missing ? (
              <p className="mt-4 text-[0.8125rem] text-warning">
                {missing === 1 ? 'One product you sold has' : `${missing} products you sold have`}{' '}
                no cost yet, so the real profit is lower.{' '}
                <Link href="/finance/costs" className="underline underline-offset-2">
                  Add product costs
                </Link>
              </p>
            ) : null}
            <p className="mt-4 text-[0.8125rem] text-stone">{extras.join(' ')}</p>
          </>
        ) : (
          <Skeleton className="h-24" />
        )}
      </CardBody>
    </Card>
  );
}
