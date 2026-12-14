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
} from '@/contracts';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { PayAccount } from '@/features/commissions/components/pay-account';
import { usePaymentAccounts } from '@/features/commissions/hooks';
import { AreaPicker } from '@/features/worker-search/components/area-picker';
import { useAreas } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';
import { useSession } from '@/lib/session';
import { callSupport, supportPhoneLabel } from '@/lib/support';
import { colors, radius, spacing } from '@/theme';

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

import { CartLoading, EmptyCart } from './cart-view';
import { OrderPlaced } from './order-placed';
import { WalletFields } from './wallet-fields';

const DELIVERY_METHODS: readonly DeliveryMethod[] = ['HOME_DELIVERY', 'PICKUP'];

/** "অর্ডার দিন": how to get the things, how to pay, and the total. */
export function CheckoutView() {
  return (
    <Screen edges={['top', 'bottom']}>
      <BackButton fallback="/shop/cart" />
      <Text variant="title" accessibilityRole="header">
        অর্ডার দিন
      </Text>
      <Checkout />
    </Screen>
  );
}

function Checkout() {
  const ready = useCartReady();
  const count = useCart((state) => state.items.length);
  const cart = useCartLines();
  const settings = useShopSettings();
  const areas = useAreas();
  const accounts = usePaymentAccounts();
  const { user } = useSession();
  const create = useCreateOrder();

  if (create.data) return <OrderPlaced order={create.data} />;
  // The cart is emptied a moment before the order is shown.
  if (!ready || (count === 0 && create.isPending)) return <CartLoading />;
  if (count === 0) return <EmptyCart />;

  // Checked by data, not by status: a failed refetch must not throw away a half-filled form.
  const failed = [settings, areas].filter((query) => query.isError && !query.data);
  if (cart.error || failed.length > 0) {
    return (
      <ErrorState
        message={toApiError(cart.error ?? failed[0]?.error).message}
        onRetry={() => {
          if (cart.error) cart.refetch();
          failed.forEach((query) => void query.refetch());
        }}
        retrying={cart.isRefetching || failed.some((query) => query.isRefetching)}
      />
    );
  }
  // Without the accounts cash still works.
  if (!cart.lines || !settings.data || !areas.data || accounts.isPending) return <CartLoading />;
  return (
    <CheckoutForm
      lines={cart.lines}
      homeDeliveryFee={settings.data.homeDeliveryFee}
      areas={areas.data}
      accounts={accounts.data ?? {}}
      phone={user ? formatPhoneLocal(user.phone) : ''}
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
  const { control, handleSubmit, setError, trigger, formState } = useForm<CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: emptyCheckout(phone),
    mode: 'onTouched',
  });
  const { errors } = formState;
  const [deliveryMethod, paymentMethod] = useWatch({
    control,
    name: ['deliveryMethod', 'paymentMethod'],
  });
  const wallets = MOBILE_WALLET_METHODS.filter((method) => accounts[method] !== undefined);
  const wallet = MOBILE_WALLET_METHODS.find((method) => method === paymentMethod) ?? null;
  const totals = cartTotals(lines, deliveryMethod ?? 'PICKUP', homeDeliveryFee);

  // The buyer may already have sent the money when a price changes, so the new total is never
  // swapped in quietly: from choosing a wallet on, a change has to be accepted.
  const quote = quoteKey(lines, homeDeliveryFee);
  const [acceptedQuote, setAcceptedQuote] = useState<string | null>(null);
  const quoteChanged = wallet !== null && acceptedQuote !== null && acceptedQuote !== quote;

  const unavailable = hasUnavailable(lines);
  const blocked = unavailable || quoteChanged;

  const submit = handleSubmit((values) => {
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
          setError('trxId', { type: 'server', message: apiError.message });
          return;
        }
        let placed = false;
        for (const [path, message] of Object.entries(apiError.fieldErrors())) {
          const field = API_FIELD_TO_FORM[path.split('.')[0] ?? ''];
          if (field) {
            setError(field, { type: 'server', message });
            placed = true;
          }
        }
        if (!placed) setFormError(apiError.message);
      },
    });
  });

  return (
    <>
      <Card style={styles.card}>
        <Text variant="heading">১. কীভাবে নেবেন</Text>
        <Controller
          control={control}
          name="deliveryMethod"
          render={({ field, fieldState }) => (
            <View style={styles.field}>
              <View style={styles.wrap}>
                {DELIVERY_METHODS.map((value) => (
                  <Chip
                    key={value}
                    label={`${DELIVERY_METHOD_LABELS[value]} · ${
                      value === 'PICKUP' || homeDeliveryFee === 0
                        ? 'চার্জ নেই'
                        : formatTaka(homeDeliveryFee)
                    }`}
                    selected={field.value === value}
                    onPress={() => {
                      field.onChange(value);
                      field.onBlur();
                    }}
                  />
                ))}
              </View>
              <FieldMessage message={fieldState.error?.message} />
            </View>
          )}
        />
        {deliveryMethod === 'HOME_DELIVERY' ? (
          <>
            <Controller
              control={control}
              name="areaId"
              render={({ field, fieldState }) => (
                <View style={styles.field}>
                  <Text variant="label">এলাকা</Text>
                  <AreaPicker
                    areas={areas}
                    value={field.value ?? undefined}
                    onChange={(areaId) => {
                      field.onChange(areaId ?? null);
                      field.onBlur();
                    }}
                    emptyLabel="এলাকা বাছুন"
                    invalid={fieldState.invalid}
                  />
                  <FieldMessage message={fieldState.error?.message} />
                </View>
              )}
            />
            <FormTextField
              control={control}
              name="address"
              label="ঠিকানা"
              placeholder="বাড়ি, রাস্তা, কোনো চেনা জায়গার পাশে"
              multiline
              textAlignVertical="top"
              numberOfLines={2}
            />
          </>
        ) : null}
        <FormTextField
          control={control}
          name="phone"
          label="যোগাযোগের নম্বর"
          hint="অর্ডার নিয়ে এই নম্বরে ফোন করা হবে।"
          keyboardType="phone-pad"
          autoComplete="tel"
        />
        <FormTextField
          control={control}
          name="note"
          label="নোট (ইচ্ছা হলে)"
          placeholder="যেমন: বিকেলের পরে দিলে ভালো হয়"
          multiline
          textAlignVertical="top"
          numberOfLines={2}
        />
      </Card>

      <Card style={styles.card}>
        <Text variant="heading">২. কীভাবে টাকা দেবেন</Text>
        <Controller
          control={control}
          name="paymentMethod"
          render={({ field, fieldState }) => (
            <View style={styles.field}>
              <View style={styles.wrap}>
                {(['CASH', ...wallets] as const).map((value) => (
                  <Chip
                    key={value}
                    label={PAYMENT_METHOD_LABELS[value]}
                    selected={field.value === value}
                    onPress={() => {
                      if (isMobileWallet(value) && !wallet) setAcceptedQuote(quote);
                      field.onChange(value);
                      field.onBlur();
                      // The sender number's rule depends on the method.
                      if (errors.senderAccount) void trigger('senderAccount');
                    }}
                  />
                ))}
              </View>
              <FieldMessage message={fieldState.error?.message} />
            </View>
          )}
        />
        {paymentMethod === 'CASH' ? (
          <Text color="textMuted">জিনিস হাতে পাওয়ার সময় নগদ টাকা দেবেন।</Text>
        ) : null}
        {quoteChanged ? (
          <View style={styles.warning} accessibilityRole="alert">
            <Text weight="semibold">কার্ট, দাম বা ডেলিভারি চার্জ বদলেছে</Text>
            <Text>
              এখন মোট {formatTaka(totals.total)}। আগের মোট টাকা পাঠিয়ে থাকলে আবার পাঠাবেন না, আমাদের
              সাথে যোগাযোগ করুন।
            </Text>
            {supportPhoneLabel ? (
              <Button
                title={`ফোন করুন: ${supportPhoneLabel}`}
                variant="outline"
                fullWidth
                onPress={callSupport}
              />
            ) : null}
            <Button
              title="টাকা পাঠাইনি, নতুন মোট ঠিক আছে"
              variant="outline"
              fullWidth
              onPress={() => setAcceptedQuote(quote)}
            />
          </View>
        ) : wallet && deliveryMethod === null ? (
          <Text color="textMuted">আগে কীভাবে নেবেন বাছুন, তারপর কত টাকা পাঠাবেন দেখা যাবে।</Text>
        ) : wallet ? (
          <>
            <PayAccount method={wallet} accounts={accounts} amount={totals.total} />
            <Text variant="label" color="textMuted">
              টাকা পাঠানোর পর যে মেসেজ আসে, সেখানে TrxID থাকে। অ্যাডমিন টাকা মিলিয়ে দেখে অর্ডার নিশ্চিত
              করবেন।
            </Text>
            <WalletFields
              control={control}
              wallet={wallet}
              names={{ trxId: 'trxId', senderAccount: 'senderAccount', proof: 'proof' }}
            />
          </>
        ) : null}
      </Card>

      <Card>
        <View style={styles.between}>
          <Text variant="heading">আপনার অর্ডার</Text>
          <Button
            title="কার্ট বদলান"
            variant="ghost"
            onPress={() => router.dismissTo('/shop/cart')}
          />
        </View>
        {lines.map((line) => (
          <SummaryRow key={line.item.productId} line={line} />
        ))}
        <View style={styles.totals}>
          <Amount label="পণ্যের দাম" amount={formatTaka(totals.subtotal)} />
          {deliveryMethod ? (
            <Amount
              label="ডেলিভারি চার্জ"
              amount={totals.deliveryFee === 0 ? 'নেই' : formatTaka(totals.deliveryFee)}
            />
          ) : null}
          <View style={styles.between}>
            <Text weight="semibold">মোট</Text>
            <Text variant="title" color="primary" accessibilityLiveRegion="polite">
              {formatTaka(totals.total)}
            </Text>
          </View>
        </View>
        <FieldMessage
          message={
            unavailable
              ? 'একটা পণ্য এখন আর বিক্রি হচ্ছে না। কার্ট থেকে সেটা বাদ দিন।'
              : // The fields are above and may be off the screen.
                Object.keys(errors).length > 0
                ? 'ওপরে লাল লেখা জায়গাগুলো ঠিক করুন।'
                : undefined
          }
        />
        <FormError message={formError} />
        <Button
          title="অর্ডার দিন"
          variant="action"
          fullWidth
          loading={create.isPending}
          disabled={blocked}
          onPress={() => void submit()}
        />
        <Text variant="caption" color="textMuted">
          অ্যাডমিন দেখে অর্ডার নিশ্চিত করবেন, তারপর জিনিস তৈরি বা পাঠানো হবে।
        </Text>
      </Card>
    </>
  );
}

function SummaryRow({ line }: { line: CartLine }) {
  const { item, product } = line;
  return (
    <View>
      <View style={styles.between}>
        <Text variant="label" style={styles.flex}>
          {product?.nameBn ?? item.nameBn} × {toBanglaDigits(item.quantity)}{' '}
          {product ? PRODUCT_UNIT_LABELS[product.unit] : ''}
        </Text>
        <Text variant="label" weight="semibold">
          {product ? formatTaka(product.price * item.quantity) : '—'}
        </Text>
      </View>
      {product && isShort(line) ? <FieldMessage message={stockText(product)} /> : null}
    </View>
  );
}

function Amount({ label, amount }: { label: string; amount: string }) {
  return (
    <View style={styles.between}>
      <Text variant="label" color="textMuted">
        {label}
      </Text>
      <Text variant="label">{amount}</Text>
    </View>
  );
}

function FieldMessage({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: spacing.md },
  field: { gap: spacing.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  warning: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
  },
  totals: {
    gap: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
