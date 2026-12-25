'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { api, errorMessage } from '@/lib/api';
import { type CostRates, paisaToText, takaToPaisa, whole } from './unit-cost';

/** Prices every product shares; saving them recalculates every cost made of parts. */
export function CostRatesCard({
  rates,
  onSaved,
}: {
  rates: CostRates | null;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [kg, setKg] = useState(paisaToText(rates?.filamentPerKgPaisa));
  const [hour, setHour] = useState(paisaToText(rates?.printHourPaisa));
  const [failed, setFailed] = useState(rates ? String(rates.failedPrintPercent) : '');
  const [saving, setSaving] = useState(false);
  const next = {
    filamentPerKgPaisa: takaToPaisa(kg),
    printHourPaisa: takaToPaisa(hour),
    failedPrintPercent: Math.min(100, whole(failed)),
  };
  const dirty =
    !rates ||
    next.filamentPerKgPaisa !== rates.filamentPerKgPaisa ||
    next.printHourPaisa !== rates.printHourPaisa ||
    next.failedPrintPercent !== rates.failedPrintPercent;

  const save = async () => {
    setSaving(true);
    const { data, error } = await api.PUT('/v1/admin/product-costs/rates', { body: next });
    setSaving(false);
    if (!data) return toast('error', errorMessage(error));
    toast(
      'success',
      data.updated
        ? `Saved. ${data.updated} product ${data.updated === 1 ? 'cost' : 'costs'} updated.`
        : 'Saved',
    );
    onSaved();
  };

  return (
    <Card>
      <CardHeader
        title="Prices used for every product"
        description="Change one here and every product cost updates by itself."
      />
      <CardBody>
        <form
          className="grid items-start gap-4 sm:grid-cols-[repeat(3,minmax(0,1fr))_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Field label="Filament, 1 kg (৳)" hint="What you pay for one roll of 1 kg">
            <Input
              type="number"
              min={0}
              step="any"
              value={kg}
              onChange={(e) => setKg(e.target.value)}
            />
          </Field>
          <Field label="Printing, 1 hour (৳)" hint="Electricity and printer wear">
            <Input
              type="number"
              min={0}
              step="any"
              value={hour}
              onChange={(e) => setHour(e.target.value)}
            />
          </Field>
          <Field label="Failed prints (%)" hint="5 means about 1 in 20 prints fails">
            <Input
              type="number"
              min={0}
              max={100}
              value={failed}
              onChange={(e) => setFailed(e.target.value)}
            />
          </Field>
          <Button
            type="submit"
            className="sm:mt-[1.625rem]"
            disabled={saving || !dirty || next.filamentPerKgPaisa === 0}
          >
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
