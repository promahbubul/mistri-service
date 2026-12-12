import {
  bdPhoneSchema,
  createOrderBodySchema,
  isMobileWallet,
  type CreateOrderBody,
  type DeliveryMethod,
} from '@mistri/shared';
import { z } from 'zod';

import { toAsciiDigits } from '@/features/commissions/schemas';
import type { UploadedPhoto } from '@/lib/upload';

type PaymentMethod = CreateOrderBody['paymentMethod'];

export interface CheckoutValues {
  deliveryMethod: DeliveryMethod | null;
  areaId: number | null;
  address: string;
  phone: string;
  note: string;
  paymentMethod: PaymentMethod | null;
  trxId: string;
  senderAccount: string;
  proof: UploadedPhoto | null;
}

export const emptyCheckout = (phone: string): CheckoutValues => ({
  deliveryMethod: null,
  areaId: null,
  address: '',
  phone,
  note: '',
  paymentMethod: null,
  trxId: '',
  senderAccount: '',
  proof: null,
});

/** Where an api field error belongs on the form. */
export const API_FIELD_TO_FORM: Record<string, keyof CheckoutValues | undefined> = {
  deliveryMethod: 'deliveryMethod',
  areaId: 'areaId',
  address: 'address',
  phone: 'phone',
  note: 'note',
  paymentMethod: 'paymentMethod',
  trxId: 'trxId',
  senderAccount: 'senderAccount',
  proofKey: 'proof',
};

/** The order itself: what and how much. The rest of the body comes from the form. */
export type OrderedItems = Pick<CreateOrderBody, 'items' | 'expectedTotal'>;

/** The request body, with only the fields that the chosen delivery and payment need. */
export function toOrderBody(values: CheckoutValues, order: OrderedItems): CreateOrderBody {
  const paymentMethod = values.paymentMethod ?? 'CASH';
  return {
    ...order,
    deliveryMethod: values.deliveryMethod ?? 'PICKUP',
    ...(values.deliveryMethod === 'HOME_DELIVERY' && {
      address: values.address,
      areaId: values.areaId ?? undefined,
    }),
    phone: toAsciiDigits(values.phone),
    note: values.note.trim() || undefined,
    paymentMethod,
    ...(isMobileWallet(paymentMethod) && {
      trxId: values.trxId.trim() || undefined,
      senderAccount: toAsciiDigits(values.senderAccount) || undefined,
      proofKey: values.proof?.key,
    }),
  };
}

const ANY_ORDER: OrderedItems = {
  items: [{ productId: '00000000-0000-4000-8000-000000000000', quantity: 1 }],
  expectedTotal: 0,
};
const ANY_PHONE = '01700000000';

/**
 * The checkout form. Every rule is the api's own (createOrderBodySchema). That schema only looks at
 * the address and the TrxID once the simpler fields are right, so each part is checked by itself:
 * the buyer then sees every problem at once.
 */
export const checkoutSchema = z.custom<CheckoutValues>().superRefine((values, ctx) => {
  if (values.deliveryMethod === null) {
    ctx.addIssue({ code: 'custom', path: ['deliveryMethod'], message: 'কীভাবে নেবেন, বাছুন' });
  }
  if (values.paymentMethod === null) {
    ctx.addIssue({ code: 'custom', path: ['paymentMethod'], message: 'কীভাবে টাকা দেবেন, বাছুন' });
  }
  const phone = bdPhoneSchema.safeParse(toAsciiDigits(values.phone));
  if (!phone.success) {
    ctx.addIssue({
      code: 'custom',
      path: ['phone'],
      message: phone.error.issues[0]?.message ?? 'সঠিক নম্বর দিন',
    });
  }
  const good = { ...values, phone: ANY_PHONE, note: '' };
  const parts: CheckoutValues[] = [
    { ...good, note: values.note, deliveryMethod: 'PICKUP', paymentMethod: 'CASH' },
    { ...good, paymentMethod: 'CASH' },
    { ...good, deliveryMethod: 'PICKUP' },
  ];
  const seen = new Set<string>();
  for (const part of parts) {
    const parsed = createOrderBodySchema.safeParse(toOrderBody(part, ANY_ORDER));
    for (const issue of parsed.error?.issues ?? []) {
      const field = API_FIELD_TO_FORM[String(issue.path[0])];
      // One message per field: the first is the one that matters.
      if (!field || seen.has(field)) continue;
      seen.add(field);
      ctx.addIssue({ code: 'custom', path: [field], message: issue.message });
    }
  }
});
