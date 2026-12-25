import { Package } from 'lucide-react';
import Link from 'next/link';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/page';
import { type Schemas } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatSignedTaka, formatTaka, humanize } from '@/lib/format';

type Row = Schemas['ProfitLossDto_Output']['byProduct'][number];

/** Sales, product cost and profit of everything sold in the period, one line per finish. */
export function ProductProfits({ rows }: { rows: Row[] }) {
  return (
    <Card>
      <CardHeader
        title="Profit by product"
        description="Before coupons, delivery, ads and other expenses"
      />
      {rows.length === 0 ? (
        <EmptyState icon={<Package />} title="Nothing sold in this period">
          Choose a longer period to see earlier sales.
        </EmptyState>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm">
            <thead className="text-left text-xs text-stone">
              <tr>
                <th className="pb-2.5 pl-5 font-medium">Product</th>
                <th className="px-4 pb-2.5 text-right font-medium">Sold</th>
                <th className="px-4 pb-2.5 text-right font-medium">Sales</th>
                <th className="px-4 pb-2.5 text-right font-medium">Product cost</th>
                <th className="pr-5 pb-2.5 text-right font-medium">Your profit</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.variantId} className="border-t border-line">
                  <td className="py-3 pl-5">
                    <span className="block font-medium text-ink">{r.nameEn}</span>
                    <span className="block text-xs text-stone">
                      {Object.values(r.options).map(humanize).join(' · ') || r.sku}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right tabular">{r.units}</td>
                  <td className="px-4 py-3 text-right tabular">{formatTaka(r.revenuePaisa)}</td>
                  <td className="px-4 py-3 text-right tabular">
                    {r.costPaisa === null ? (
                      <Link href="/finance/costs" className="underline underline-offset-2">
                        Add cost
                      </Link>
                    ) : (
                      formatTaka(r.costPaisa)
                    )}
                  </td>
                  <td
                    className={cn(
                      'py-3 pr-5 text-right font-medium tabular',
                      (r.profitPaisa ?? 0) < 0 ? 'text-danger' : 'text-ink',
                    )}
                  >
                    {r.profitPaisa === null ? '—' : formatSignedTaka(r.profitPaisa)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
