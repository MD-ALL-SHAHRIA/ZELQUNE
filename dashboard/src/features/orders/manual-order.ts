import { type Schemas } from '@/lib/api';

export type ManualOrderBody = Schemas['ManualOrderRequestDto'];
export type OrderSource = ManualOrderBody['source'];
export type PaymentMethod = ManualOrderBody['paymentMethod'];

export const SOURCE_LABEL: Record<OrderSource, string> = {
  whatsapp: 'WhatsApp',
  facebook: 'Facebook or Messenger',
  instagram: 'Instagram',
  phone: 'Phone call',
  in_person: 'In person',
  other: 'Other',
};
export const SOURCES = Object.keys(SOURCE_LABEL) as OrderSource[];

/** Where staff took the order, or null for orders placed on the website. */
export function manualSource(utm: Record<string, string> | null): string | null {
  if (utm?.medium !== 'manual') return null;
  return SOURCE_LABEL[utm.source as OrderSource] ?? 'Other';
}

/** A Bangladeshi mobile number as 01XXXXXXXXX from however it was pasted, or null. */
export function localPhone(text: string): string | null {
  const latin = text.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
  const digits = latin.replace(/\D/g, '').replace(/^(00)?880?(?=1)/, '0');
  return /^01[3-9]\d{8}$/.test(digits) ? digits : null;
}

/** Text of a money field in taka to paisa; empty = null, never negative. */
export function takaField(text: string): number | null {
  if (!text.trim()) return null;
  const n = Math.round(Number(text) * 100);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export interface OrderDraft {
  name: string;
  phone: string;
  email: string;
  items: { variantId: string; qty: number }[];
  delivery: 'HOME' | 'PICKUP';
  district: string;
  area: string;
  line: string;
  landmark: string;
  note: string;
  source: OrderSource;
  discount: string;
  /** Empty = the shop's own delivery fee. */
  shippingFee: string;
  method: PaymentMethod;
  paid: string;
  trxId: string;
  confirmed: boolean;
}

export const blankDraft = (): OrderDraft => ({
  name: '',
  phone: '',
  email: '',
  items: [],
  delivery: 'HOME',
  district: 'dhaka',
  area: '',
  line: '',
  landmark: '',
  note: '',
  source: 'whatsapp',
  discount: '',
  shippingFee: '',
  method: 'COD',
  paid: '',
  trxId: '',
  confirmed: true,
});

/** The first thing still missing, in the order of the form; null when it can be saved. */
export function missing(d: OrderDraft, totalPaisa: number | null): string | null {
  if (!localPhone(d.phone)) return 'Enter an 11-digit mobile number';
  if (d.name.trim().length < 2) return 'Enter the customer’s name';
  if (d.items.length === 0) return 'Add at least one product';
  if (!d.area) return 'Choose the area';
  if (d.delivery === 'HOME' && d.line.trim().length < 5) return 'Enter the house and road';
  if (d.method !== 'COD') {
    const paid = takaField(d.paid);
    if (!paid) return 'Enter the amount the customer sent';
    if (totalPaisa !== null && paid > totalPaisa) return 'The amount paid is more than the total';
    if (!/^[A-Za-z0-9]{6,20}$/.test(d.trxId.replace(/[\s-]/g, '')))
      return 'Enter the transaction ID';
  }
  return null;
}

export function toBody(d: OrderDraft): ManualOrderBody {
  const mobile = d.method !== 'COD';
  return {
    items: d.items,
    customer: {
      name: d.name.trim(),
      phone: localPhone(d.phone) ?? d.phone,
      email: d.email.trim() || null,
    },
    address: {
      district: d.district,
      area: d.area,
      line: d.line.trim() || 'Collected from the workshop',
      landmark: d.landmark.trim() || null,
      label: null,
      delivery: d.delivery,
      note: d.note.trim() || null,
    },
    source: d.source,
    discountPaisa: takaField(d.discount) ?? 0,
    shippingFeePaisa: takaField(d.shippingFee),
    paymentMethod: d.method,
    paidPaisa: mobile ? takaField(d.paid) : null,
    trxId: mobile ? d.trxId.trim() : null,
    confirmed: d.confirmed,
  };
}
