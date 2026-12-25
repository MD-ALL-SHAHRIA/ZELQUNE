'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatTaka } from '@/lib/format';
import {
  type CostItem,
  type CostRates,
  paisaToText,
  profitPerPiece,
  sumLines,
  takaToPaisa,
  unitCostLines,
  whole,
} from './unit-cost';

const AMOUNTS = [
  { key: 'electrical', label: 'Light parts (৳)', hint: 'Bulb, holder, cable, switch' },
  { key: 'materials', label: 'Other materials (৳)', hint: 'Wood, felt, glue, screws' },
  { key: 'packaging', label: 'Packing (৳)', hint: 'Box, foam, tape, card' },
  { key: 'labour', label: 'Labour (৳)', hint: 'Cleaning, fitting, packing' },
  { key: 'other', label: 'Anything else (৳)', hint: 'Any other cost for one piece' },
] as const;

/** What one piece is made of, with cost and profit worked out while typing. Owner only. */
export function CostDialog({
  item,
  name,
  rates,
  onClose,
  onSaved,
}: {
  item: CostItem;
  name: string;
  rates: CostRates | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const p = item.parts;
  const [form, setForm] = useState({
    grams: p?.filamentGrams ? String(p.filamentGrams) : '',
    hours: p && p.printMinutes >= 60 ? String(Math.floor(p.printMinutes / 60)) : '',
    minutes: p && p.printMinutes % 60 ? String(p.printMinutes % 60) : '',
    electrical: paisaToText(p?.electricalPaisa),
    materials: paisaToText(p?.materialsPaisa),
    packaging: paisaToText(p?.packagingPaisa),
    labour: paisaToText(p?.labourPaisa),
    // A single total typed earlier is kept until it is split up.
    other: paisaToText(p ? p.otherPaisa : (item.costPaisa ?? 0)),
  });
  const input = (key: keyof typeof form) => ({
    type: 'number',
    min: 0,
    inputMode: 'decimal' as const,
    placeholder: '0',
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  const parts = {
    filamentGrams: whole(form.grams),
    printMinutes: whole(form.hours) * 60 + whole(form.minutes),
    electricalPaisa: takaToPaisa(form.electrical),
    materialsPaisa: takaToPaisa(form.materials),
    packagingPaisa: takaToPaisa(form.packaging),
    labourPaisa: takaToPaisa(form.labour),
    otherPaisa: takaToPaisa(form.other),
  };
  const lines = unitCostLines(parts, rates);
  const total = sumLines(lines);
  const profit = total ? profitPerPiece(item.pricePaisa, total) : null;
  const needsRates = !rates && (parts.filamentGrams > 0 || parts.printMinutes > 0);

  const save = async () => {
    setSaving(true);
    const { error } = await api.PUT('/v1/admin/product-costs/{id}', {
      params: { path: { id: item.variantId } },
      body: parts,
    });
    setSaving(false);
    if (error) return toast('error', errorMessage(error));
    toast('success', `Cost of ${name} saved`);
    onSaved();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={name}
      description="What one piece costs you. Leave a box empty if it does not apply."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={saving || needsRates}>
            {saving ? 'Saving…' : 'Save cost'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-x-4 gap-y-3.5">
        <Field label="Filament (grams)" hint="Bambu Studio shows it after slicing">
          <Input {...input('grams')} />
        </Field>
        <div>
          <p className="mb-1.5 text-[0.8125rem] font-medium text-ink">Printing time</p>
          <div className="grid grid-cols-2 gap-2">
            <Input {...input('hours')} aria-label="Printing hours" placeholder="Hours" />
            <Input {...input('minutes')} aria-label="Printing minutes" placeholder="Min" />
          </div>
          <p className="mt-1.5 text-xs text-stone">All plates together</p>
        </div>
        {AMOUNTS.map((a) => (
          <Field key={a.key} label={a.label} hint={a.hint}>
            <Input {...input(a.key)} />
          </Field>
        ))}
      </div>
      {needsRates ? (
        <p role="alert" className="mt-4 text-sm text-danger">
          First save your filament price and printing cost at the top of the page.
        </p>
      ) : null}

      <dl className="mt-5 border-t border-line pt-3 text-sm">
        {lines
          .filter((l) => l.paisa > 0)
          .map((l) => (
            <div key={l.label} className="flex justify-between py-1 text-stone">
              <dt>{l.label}</dt>
              <dd className="tabular">{formatTaka(l.paisa)}</dd>
            </div>
          ))}
        <div className="flex justify-between py-1.5 font-medium text-ink">
          <dt>Cost of one piece</dt>
          <dd className="tabular">{formatTaka(total)}</dd>
        </div>
        <div className="flex justify-between py-1.5 text-ink">
          <dt>Customer pays</dt>
          <dd className="tabular">{item.pricePaisa ? formatTaka(item.pricePaisa) : 'No price'}</dd>
        </div>
        <div
          className={cn(
            'mt-1.5 flex justify-between border-t border-line pt-2.5 text-base font-semibold',
            profit && profit.paisa < 0 ? 'text-danger' : 'text-ink',
          )}
        >
          <dt>{profit && profit.paisa < 0 ? 'You lose' : 'You keep'}</dt>
          <dd className="tabular">
            {profit ? `${formatTaka(Math.abs(profit.paisa))} · ${profit.percent}%` : '—'}
          </dd>
        </div>
      </dl>
    </Dialog>
  );
}
