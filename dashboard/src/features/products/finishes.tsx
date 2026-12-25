'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { profitPerPiece } from '@/features/finance/unit-cost';
import { api, errorMessage, type Schemas } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatTaka, humanize } from '@/lib/format';

type Product = Schemas['AdminProductDto_Output'];
type Variant = Product['variants'][number];

const taka = (paisa: number | null | undefined) => (paisa ? String(paisa / 100) : '');
const toPaisa = (v: string) => (v.trim() ? Math.max(0, Math.round(Number(v) * 100)) : null);

/** One finish: its retail price (history kept by the catalog) and, for the owner, the profit. */
function FinishRow({ v, owner, onSaved }: { v: Variant; owner: boolean; onSaved: () => void }) {
  const toast = useToast();
  const [price, setPrice] = useState(taka(v.basePrice?.amountPaisa));
  const [saving, setSaving] = useState(false);
  const priceP = toPaisa(price);
  const dirty = priceP !== (v.basePrice?.amountPaisa ?? null);
  const profit = profitPerPiece(priceP, v.costPaisa);

  const save = async () => {
    setSaving(true);
    if (priceP && priceP !== v.basePrice?.amountPaisa) {
      const compareAt = v.basePrice?.compareAtPaisa ?? null;
      const { error } = await api.PUT('/v1/admin/variants/{id}/price', {
        params: { path: { id: v.id } },
        body: {
          amountPaisa: priceP,
          compareAtPaisa: compareAt && compareAt > priceP ? compareAt : null,
        },
      });
      if (error) {
        setSaving(false);
        return toast('error', errorMessage(error));
      }
    }
    setSaving(false);
    toast('success', `${v.sku} saved`);
    onSaved();
  };

  return (
    <tr className="border-t border-line">
      <td className="py-2.5 pl-5">
        {Object.values(v.options)
          .map((x) => humanize(String(x)))
          .join(' · ') || '—'}
        <span className="block text-xs text-stone tabular">{v.sku}</span>
      </td>
      <td className="px-3 py-2">
        <Input
          type="number"
          min={1}
          aria-label={`Price of ${v.sku}`}
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className="ml-auto w-28 text-right"
        />
      </td>
      {owner ? (
        <>
          <td className="px-3 py-2.5 text-right tabular">
            <Link href="/finance/costs" className="underline underline-offset-2">
              {v.costPaisa === null ? 'Add cost' : formatTaka(v.costPaisa)}
            </Link>
          </td>
          <td className="px-3 py-2.5 text-right tabular">
            {profit ? (
              <span className={profit.paisa < 0 ? 'text-danger' : 'text-ink'}>
                {profit.paisa < 0 ? '−' : ''}
                {formatTaka(Math.abs(profit.paisa))}
                <span className="block text-xs text-stone">{profit.percent}%</span>
              </span>
            ) : (
              <span className="text-stone">—</span>
            )}
          </td>
        </>
      ) : null}
      <td className="py-2.5 pr-5 text-right">
        {dirty ? (
          <Button size="sm" disabled={saving || !priceP} onClick={() => void save()}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        ) : (
          <Badge tone={v.isActive ? 'success' : 'neutral'}>{v.isActive ? 'Shown' : 'Hidden'}</Badge>
        )}
      </td>
    </tr>
  );
}

export function Finishes({ product, onSaved }: { product: Product; onSaved: () => void }) {
  const { state } = useAuth();
  const owner = 'user' in state && state.user.role === 'OWNER';
  return (
    <table className="w-full min-w-[30rem] text-sm">
      <thead className="text-left text-xs text-stone">
        <tr>
          <th className="py-2.5 pl-5 font-medium">Finish</th>
          <th className="px-3 py-2.5 text-right font-medium">Price (৳)</th>
          {owner ? (
            <>
              <th className="px-3 py-2.5 text-right font-medium">Your cost</th>
              <th className="px-3 py-2.5 text-right font-medium">You keep</th>
            </>
          ) : null}
          <th className="py-2.5 pr-5">
            <span className="sr-only">Save</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {product.variants.map((v) => (
          <FinishRow
            key={`${v.id}-${v.basePrice?.amountPaisa}`}
            v={v}
            owner={owner}
            onSaved={onSaved}
          />
        ))}
      </tbody>
    </table>
  );
}
