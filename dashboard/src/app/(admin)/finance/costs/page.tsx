'use client';

import { Calculator, Lock, Package } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState, PageHeader } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { CostDialog } from '@/features/finance/cost-dialog';
import { CostRatesCard } from '@/features/finance/cost-rates';
import { type CostItem, profitPerPiece } from '@/features/finance/unit-cost';
import { api, errorMessage, type Schemas } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { formatTaka, humanize } from '@/lib/format';

type List = Schemas['ProductCostListDto_Output'];

const finish = (item: CostItem) =>
  Object.values(item.options)
    .map((v) => humanize(v))
    .join(' · ');

export default function ProductCostsPage() {
  const { state } = useAuth();
  const toast = useToast();
  const [list, setList] = useState<List | null>(null);
  const [editing, setEditing] = useState<CostItem | null>(null);
  const owner = 'user' in state && state.user.role === 'OWNER';

  const load = useCallback(() => {
    if (!owner) return;
    void api.GET('/v1/admin/product-costs').then(({ data, error }) => {
      if (data) setList(data);
      else toast('error', errorMessage(error));
    });
  }, [owner, toast]);
  useEffect(load, [load]);

  if (!owner)
    return (
      <>
        <PageHeader title="Product costs" />
        <Card>
          <EmptyState
            icon={<Lock />}
            title="Only the owner can see product costs"
            action={
              <Link href="/" className={buttonClass('secondary', 'sm')}>
                Back to overview
              </Link>
            }
          />
        </Card>
      </>
    );

  const entered = list?.items.filter((i) => i.costPaisa !== null).length ?? 0;

  return (
    <>
      <PageHeader
        title="Product costs"
        crumbs={[{ href: '/finance', label: 'Profit and loss' }]}
        description="What each piece costs you and what you keep. Only you can see this; customers see the price."
      />
      <div className="space-y-4">
        {list ? (
          <CostRatesCard key={JSON.stringify(list.rates)} rates={list.rates} onSaved={load} />
        ) : (
          <Skeleton className="h-40" />
        )}
        <Card>
          <CardHeader
            title="Profit on one piece"
            description="Everyday price minus your cost, before delivery, ads, coupons and sales."
            action={
              list ? (
                <span className="text-xs whitespace-nowrap text-stone tabular">
                  {entered} of {list.items.length} added
                </span>
              ) : null
            }
          />
          {!list ? (
            <div className="space-y-2 px-4 pb-4">
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="h-14" />
              ))}
            </div>
          ) : list.items.length === 0 ? (
            <EmptyState icon={<Calculator />} title="No products yet">
              Products with a finish appear here.
            </EmptyState>
          ) : (
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[40rem] text-sm">
                <thead className="text-left text-xs text-stone">
                  <tr>
                    <th className="pb-2.5 pl-5 font-medium">Product</th>
                    <th className="px-4 pb-2.5 text-right font-medium">Price</th>
                    <th className="px-4 pb-2.5 text-right font-medium">Your cost</th>
                    <th className="px-4 pb-2.5 text-right font-medium">You keep</th>
                    <th className="pr-5 pb-2.5">
                      <span className="sr-only">Edit cost</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {list.items.map((item) => {
                    const profit = profitPerPiece(item.pricePaisa, item.costPaisa);
                    const label = finish(item);
                    return (
                      <tr key={item.variantId} className="border-t border-line hover:bg-ink/3">
                        <td className="py-2.5 pl-5">
                          <div className="flex items-center gap-3">
                            <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-sand text-stone">
                              {item.imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element -- admin thumbnail of the stored file
                                <img
                                  src={item.imageUrl}
                                  alt=""
                                  className="absolute inset-0 h-full w-full object-cover"
                                />
                              ) : (
                                <Package className="size-4" aria-hidden />
                              )}
                            </span>
                            <span className="min-w-0">
                              <span className="flex items-center gap-2 font-medium text-ink">
                                {item.nameEn}
                                {item.status === 'DRAFT' ? (
                                  <Badge tone="warning">Draft</Badge>
                                ) : null}
                              </span>
                              <span className="block text-xs text-stone">{label || item.sku}</span>
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular">
                          {item.pricePaisa ? formatTaka(item.pricePaisa) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular">
                          {item.costPaisa === null ? (
                            <span className="text-stone">Not added</span>
                          ) : (
                            formatTaka(item.costPaisa)
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular">
                          {profit ? (
                            <span
                              className={cn(
                                'font-medium',
                                profit.paisa < 0 ? 'text-danger' : 'text-ink',
                              )}
                            >
                              {profit.paisa < 0 ? '−' : ''}
                              {formatTaka(Math.abs(profit.paisa))}
                              <span className="block text-xs font-normal text-stone">
                                {profit.percent}% of the price
                              </span>
                            </span>
                          ) : (
                            <span className="text-stone">—</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-5 text-right">
                          <Button
                            size="sm"
                            variant="secondary"
                            aria-label={`${item.costPaisa === null ? 'Add' : 'Edit'} cost of ${item.nameEn}${label ? `, ${label}` : ''}`}
                            onClick={() => setEditing(item)}
                          >
                            {item.costPaisa === null ? 'Add cost' : 'Edit'}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <p className="px-1 text-[0.8125rem] text-stone">
          Rent, ads and courier bills go in{' '}
          <Link href="/finance/expenses" className="underline underline-offset-2 hover:text-ink">
            Expenses
          </Link>
          . Do not add the same filament, packing or wages in both places, or they are counted
          twice.{' '}
          <Link href="/finance" className="underline underline-offset-2 hover:text-ink">
            Profit and loss
          </Link>{' '}
          uses these costs for everything you sell.
        </p>
      </div>
      {editing ? (
        <CostDialog
          key={editing.variantId}
          item={editing}
          name={[editing.nameEn, finish(editing)].filter(Boolean).join(' · ')}
          rates={list?.rates ?? null}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      ) : null}
    </>
  );
}
