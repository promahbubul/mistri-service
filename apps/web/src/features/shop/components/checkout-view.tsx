'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  DELIVERY_METHOD_LABELS,
  formatPhoneLocal,
  formatTaka,
  isMobileWallet,
  MOBILE_WALLET_METHODS,
  PAYMENT_METHOD_LABELS,
  PRODUCT_UNIT_LABELS,
  toBanglaDigits,
  type Area,
  type DeliveryMethod,
  type PaymentAccounts,
} from '@mistri/shared';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useMe } from '@/features/auth/hooks';
import { Chip } from '@/features/bookings/components/chip';
import { PayAccount } from '@/features/commissions/components/pay-account';
import { usePaymentAccounts } from '@/features/commissions/hooks';
import { PhotoField } from '@/features/worker-apply/components/photo-field';
import { areaRows } from '@/features/worker-search/area-rows';
import { useAreas } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';

import { cartTotals, hasUnavailable, isShort, quoteKey, type CartLine } from '../cart';
import { useCart, useCartReady } from '../cart-store';
import {
  API_FIELD_TO_FORM,
  checkoutSchema,
  emptyCheckout,
  toOrderBody,
  type CheckoutValues,
} from '../checkout';
import { stockText } from '../format';
import { useCartLines, useCreateOrder, useShopSettings } from '../hooks';

import { CartSkeleton, EmptyCart } from './cart-view';
import { OrderPlaced } from './order-placed';

const DELIVERY_METHODS: readonly DeliveryMethod[] = ['HOME_DELIVERY', 'PICKUP'];

/** "অর্ডার দিন": how to get the things, how to pay, and the total. */
export function CheckoutView() {
  const ready = useCartReady();
  const count = useCart((state) => state.items.length);
  const cart = useCartLines();
  const settings = useShopSettings();
  const areas = useAreas();
  const accounts = usePaymentAccounts();
  const me = useMe();
  const create = useCreateOrder();

  // Next.js keeps a page you leave (hidden, state and all) and only runs effect cleanups. Without
  // this, the next checkout would open on the old "order placed" message.
  const { reset } = create;
  useEffect(() => () => reset(), [reset]);

  if (create.data) return <OrderPlaced order={create.data} />;
  // The cart is emptied a moment before the order is shown.
  if (!ready || (count === 0 && create.isPending)) return <CartSkeleton />;
  if (count === 0) return <EmptyCart />;

  // Checked by data, not by status: a failed refetch must not throw away a half-filled form.
  const failed = [settings, areas].filter((query) => query.isError && !query.data);
  if (cart.error || failed.length > 0) {
    return (
      <ErrorState
        message={toApiError(cart.error ?? failed[0]?.error).message}
        onRetry={() => {
          cart.retry();
          failed.forEach((query) => void query.refetch());
        }}
        retrying={cart.isRefetching || failed.some((query) => query.isRefetching)}
      />
    );
  }
  // Without the accounts cash still works, and without the profile the phone can be typed.
  if (!cart.lines || !settings.data || !areas.data || accounts.isPending || me.isPending) {
    return <CartSkeleton />;
  }
  return (
    <CheckoutForm
      lines={cart.lines}
      homeDeliveryFee={settings.data.homeDeliveryFee}
      areas={areas.data}
      accounts={accounts.data ?? {}}
      phone={me.data ? formatPhoneLocal(me.data.phone) : ''}
      create={create}
    />
  );
}

function CheckoutForm({
  lines,
  homeDeliveryFee,
  areas,
  accounts,
  phone,
  create,
}: {
  lines: CartLine[];
  homeDeliveryFee: number;
  areas: Area[];
  accounts: PaymentAccounts;
  phone: string;
  create: ReturnType<typeof useCreateOrder>;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: emptyCheckout(phone),
    mode: 'onTouched',
  });
  const { control, formState } = form;
  const errors = formState.errors;
  const [deliveryMethod, paymentMethod] = useWatch({
    control,
    name: ['deliveryMethod', 'paymentMethod'],
  });
  const rows = useMemo(() => areaRows(areas), [areas]);
  const wallets = MOBILE_WALLET_METHODS.filter((method) => accounts[method] !== undefined);
  const wallet = MOBILE_WALLET_METHODS.find((method) => method === paymentMethod) ?? null;
  const totals = cartTotals(lines, deliveryMethod ?? 'PICKUP', homeDeliveryFee);

  // The buyer may already have sent the money when a price changes, so the new total is never
  // swapped in quietly: from choosing a wallet on, a change has to be accepted.
  const quote = quoteKey(lines, homeDeliveryFee);
  const [acceptedQuote, setAcceptedQuote] = useState<string | null>(null);
  const quoteChanged = wallet !== null && acceptedQuote !== null && acceptedQuote !== quote;
  useEffect(() => () => setAcceptedQuote(null), []);

  const blocked = hasUnavailable(lines) || quoteChanged;

  const submit = form.handleSubmit((values) => {
    if (blocked) return;
    setFormError(null);
    const body = toOrderBody(values, {
      items: lines.map(({ item }) => ({ productId: item.productId, quantity: item.quantity })),
      expectedTotal: totals.total,
    });
    create.mutate(body, {
      onError: (error) => {
        const apiError = toApiError(error);
        if (apiError.code === 'TRX_ID_ALREADY_USED') {
          form.setError('trxId', { type: 'server', message: apiError.message });
          return;
        }
        let placed = false;
        for (const [path, message] of Object.entries(apiError.fieldErrors())) {
          const field = API_FIELD_TO_FORM[path.split('.')[0] ?? ''];
          if (field) {
            form.setError(field, { type: 'server', message });
            placed = true;
          }
        }
        if (!placed) setFormError(apiError.message);
      },
    });
  });

  return (
    <form
      noValidate
      className="grid items-start gap-4 lg:grid-cols-[1fr_22rem]"
      onSubmit={(event) => void submit(event)}
    >
      <div className="flex min-w-0 flex-col gap-4">
        <Card>
          <CardContent className="flex flex-col gap-4">
            <h2 className="text-lg font-semibold">১. কীভাবে নেবেন</h2>
            <Controller
              control={control}
              name="deliveryMethod"
              render={({ field, fieldState }) => (
                <div className="flex flex-col gap-2">
                  <div role="group" aria-label="কীভাবে নেবেন" className="flex flex-wrap gap-2">
                    {DELIVERY_METHODS.map((value) => (
                      <Chip
                        key={value}
                        selected={field.value === value}
                        onClick={() => {
                          field.onChange(value);
                          field.onBlur();
                        }}
                      >
                        {DELIVERY_METHOD_LABELS[value]} ·{' '}
                        {value === 'PICKUP' || homeDeliveryFee === 0
                          ? 'চার্জ নেই'
                          : formatTaka(homeDeliveryFee)}
                      </Chip>
                    ))}
                  </div>
                  <FieldMessage message={fieldState.error?.message} />
                </div>
              )}
            />
            {deliveryMethod === 'HOME_DELIVERY' ? (
              <>
                <FormField id="areaId" label="এলাকা" error={errors.areaId?.message}>
                  <Controller
                    control={control}
                    name="areaId"
                    render={({ field }) => (
                      <select
                        id="areaId"
                        className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm"
                        value={field.value ?? ''}
                        aria-invalid={Boolean(errors.areaId)}
                        aria-describedby={describedBy('areaId', errors.areaId?.message)}
                        onChange={(event) =>
                          field.onChange(event.target.value ? Number(event.target.value) : null)
                        }
                        onBlur={field.onBlur}
                      >
                        <option value="">এলাকা বাছুন</option>
                        {rows.map(({ area, depth }) => (
                          <option key={area.id} value={area.id}>
                            {'  '.repeat(depth)}
                            {area.nameBn}
                          </option>
                        ))}
                      </select>
                    )}
                  />
                </FormField>
                <FormField id="address" label="ঠিকানা" error={errors.address?.message}>
                  <Textarea
                    id="address"
                    rows={2}
                    placeholder="বাড়ি, রাস্তা, কোনো চেনা জায়গার পাশে"
                    aria-invalid={Boolean(errors.address)}
                    aria-describedby={describedBy('address', errors.address?.message)}
                    {...form.register('address')}
                  />
                </FormField>
              </>
            ) : null}
            <FormField
              id="phone"
              label="যোগাযোগের নম্বর"
              hint="অর্ডার নিয়ে এই নম্বরে ফোন করা হবে।"
              error={errors.phone?.message}
            >
              <Input
                id="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                className="h-11"
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={describedBy('phone', errors.phone?.message, 'hint')}
                {...form.register('phone')}
              />
            </FormField>
            <FormField id="note" label="নোট (ইচ্ছা হলে)" error={errors.note?.message}>
              <Textarea
                id="note"
                rows={2}
                placeholder="যেমন: বিকেলের পরে দিলে ভালো হয়"
                aria-invalid={Boolean(errors.note)}
                aria-describedby={describedBy('note', errors.note?.message)}
                {...form.register('note')}
              />
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-4">
            <h2 className="text-lg font-semibold">২. কীভাবে টাকা দেবেন</h2>
            <Controller
              control={control}
              name="paymentMethod"
              render={({ field, fieldState }) => (
                <div className="flex flex-col gap-2">
                  <div role="group" aria-label="টাকা দেওয়ার মাধ্যম" className="flex flex-wrap gap-2">
                    {(['CASH', ...wallets] as const).map((value) => (
                      <Chip
                        key={value}
                        selected={field.value === value}
                        onClick={() => {
                          if (isMobileWallet(value) && !wallet) setAcceptedQuote(quote);
                          field.onChange(value);
                          field.onBlur();
                          // The sender number's rule depends on the method.
                          if (errors.senderAccount) void form.trigger('senderAccount');
                        }}
                      >
                        {PAYMENT_METHOD_LABELS[value]}
                      </Chip>
                    ))}
                  </div>
                  <FieldMessage message={fieldState.error?.message} />
                </div>
              )}
            />
            {paymentMethod === 'CASH' ? (
              <p className="text-muted-foreground">জিনিস হাতে পাওয়ার সময় নগদ টাকা দেবেন।</p>
            ) : null}
            {quoteChanged ? (
              <div role="alert" className="flex flex-col gap-2 rounded-lg bg-destructive/10 p-4">
                <p className="font-semibold">কার্ট, দাম বা ডেলিভারি চার্জ বদলেছে</p>
                <p>
                  এখন মোট {formatTaka(totals.total)}। আগের মোট টাকা পাঠিয়ে থাকলে আবার পাঠাবেন না,{' '}
                  <Link href="/contact" className="font-medium underline underline-offset-4">
                    আমাদের সাথে যোগাযোগ করুন
                  </Link>
                  ।
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 w-fit"
                  onClick={() => setAcceptedQuote(quote)}
                >
                  টাকা পাঠাইনি, নতুন মোট ঠিক আছে
                </Button>
              </div>
            ) : wallet && deliveryMethod === null ? (
              <p className="text-muted-foreground">
                আগে কীভাবে নেবেন বাছুন, তারপর কত টাকা পাঠাবেন দেখা যাবে।
              </p>
            ) : wallet ? (
              <>
                <PayAccount method={wallet} accounts={accounts} amount={totals.total} />
                <p className="text-muted-foreground">
                  টাকা পাঠানোর পর যে মেসেজ আসে, সেখানে TrxID থাকে। অ্যাডমিন টাকা মিলিয়ে দেখে অর্ডার
                  নিশ্চিত করবেন।
                </p>
                <FormField id="trxId" label="TrxID" error={errors.trxId?.message}>
                  <Input
                    id="trxId"
                    placeholder="যেমন: 9A7B6C5D4E"
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    className="h-11"
                    aria-invalid={Boolean(errors.trxId)}
                    aria-describedby={describedBy('trxId', errors.trxId?.message)}
                    {...form.register('trxId')}
                  />
                </FormField>
                <FormField
                  id="senderAccount"
                  label="যে নম্বর থেকে পাঠিয়েছেন"
                  error={errors.senderAccount?.message}
                >
                  <Input
                    id="senderAccount"
                    inputMode="tel"
                    placeholder={
                      wallet === 'ROCKET' ? 'যেমন: ০১৭১২৩৪৫৬৭৮৯ (১২ সংখ্যা)' : 'যেমন: ০১৭১২৩৪৫৬৭৮'
                    }
                    autoComplete="off"
                    className="h-11"
                    aria-invalid={Boolean(errors.senderAccount)}
                    aria-describedby={describedBy('senderAccount', errors.senderAccount?.message)}
                    {...form.register('senderAccount')}
                  />
                </FormField>
                <Controller
                  control={control}
                  name="proof"
                  render={({ field, fieldState }) => (
                    <PhotoField
                      label="টাকা পাঠানোর স্ক্রিনশট (ইচ্ছা হলে)"
                      hint="থাকলে অ্যাডমিন দ্রুত মিলিয়ে নিতে পারবেন।"
                      purpose="PAYMENT_PROOF"
                      value={field.value}
                      onChange={field.onChange}
                      error={fieldState.error?.message}
                    />
                  )}
                />
              </>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card className="lg:sticky lg:top-20">
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">আপনার অর্ডার</h2>
            <Button asChild variant="link" className="h-11 px-0">
              <Link href="/cart">কার্ট বদলান</Link>
            </Button>
          </div>
          <ul className="flex flex-col gap-2">
            {lines.map((line) => (
              <SummaryRow key={line.item.productId} line={line} />
            ))}
          </ul>
          <dl className="flex flex-col gap-1 border-t pt-3">
            <Amount label="পণ্যের দাম" amount={formatTaka(totals.subtotal)} />
            {deliveryMethod ? (
              <Amount
                label="ডেলিভারি চার্জ"
                amount={totals.deliveryFee === 0 ? 'নেই' : formatTaka(totals.deliveryFee)}
              />
            ) : null}
            <div className="flex items-baseline justify-between gap-3 pt-1">
              <dt className="font-semibold">মোট</dt>
              <dd aria-live="polite" className="text-2xl font-bold text-primary">
                {formatTaka(totals.total)}
              </dd>
            </div>
          </dl>
          {hasUnavailable(lines) ? (
            <p role="alert" className="text-sm text-destructive">
              একটা পণ্য এখন আর বিক্রি হচ্ছে না। কার্ট থেকে সেটা বাদ দিন।
            </p>
          ) : null}
          <FormError message={formError} />
          <Button
            type="submit"
            variant="action"
            className="h-11 text-base"
            disabled={create.isPending || blocked}
          >
            {create.isPending ? 'পাঠানো হচ্ছে…' : 'অর্ডার দিন'}
          </Button>
          <p className="text-sm text-muted-foreground">
            অ্যাডমিন দেখে অর্ডার নিশ্চিত করবেন, তারপর জিনিস তৈরি বা পাঠানো হবে।
          </p>
        </CardContent>
      </Card>
    </form>
  );
}

function SummaryRow({ line }: { line: CartLine }) {
  const { item, product } = line;
  return (
    <li className="flex flex-col text-sm">
      <span className="flex justify-between gap-3">
        <span>
          {product?.nameBn ?? item.nameBn}
          <span className="text-muted-foreground">
            {' '}
            × {toBanglaDigits(item.quantity)} {product ? PRODUCT_UNIT_LABELS[product.unit] : ''}
          </span>
        </span>
        <span className="font-medium">
          {product ? formatTaka(product.price * item.quantity) : '—'}
        </span>
      </span>
      {product && isShort(line) ? (
        <span className="text-destructive">{stockText(product)}</span>
      ) : null}
    </li>
  );
}

function Amount({ label, amount }: { label: string; amount: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{amount}</dd>
    </div>
  );
}

function FieldMessage({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}
