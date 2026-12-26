import {
  formatPhoneLocal,
  formatTaka,
  PAYMENT_METHOD_LABELS,
  toBanglaDigits,
  type Order,
} from '@/contracts';
import { CircleCheckBig } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useSupportContact } from '@/features/auth/hooks';

/** The order number and what happens next. */
export function OrderPlaced({ order }: { order: Order }) {
  const phone = toBanglaDigits(formatPhoneLocal(order.phone));
  const officeAddress = useSupportContact().data?.address;
  return (
    <Card>
      <CardContent role="status" className="flex flex-col items-center gap-3 py-6 text-center">
        <CircleCheckBig className="size-12 text-primary" strokeWidth={1.5} aria-hidden />
        <h2 className="text-lg font-semibold">অর্ডার দেওয়া হয়েছে</h2>
        <p>
          অর্ডার নম্বর <strong>{order.orderNo}</strong> · মোট{' '}
          <strong>{formatTaka(order.total)}</strong>
        </p>
        <p className="max-w-md text-muted-foreground">
          {order.paymentMethod === 'CASH'
            ? 'অ্যাডমিন দেখে অর্ডার নিশ্চিত করবেন। জিনিস হাতে পাওয়ার সময় নগদ টাকা দেবেন।'
            : `অ্যাডমিন আপনার ${PAYMENT_METHOD_LABELS[order.paymentMethod]} টাকা (TrxID ${order.trxId ?? ''}) মিলিয়ে দেখে অর্ডার নিশ্চিত করবেন।`}
        </p>
        <p className="max-w-md text-muted-foreground">
          {order.deliveryMethod === 'HOME_DELIVERY'
            ? `আপনার ঠিকানায় পৌঁছে দেওয়া হবে। দরকার হলে ${phone} নম্বরে ফোন করা হবে।`
            : `নেওয়ার জন্য তৈরি হলে ${phone} নম্বরে জানানো হবে।${officeAddress ? ` ঠিকানা: ${officeAddress}।` : ''}`}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button asChild className="h-11 px-5">
            <Link href={`/orders/${order.id}`}>অর্ডার দেখুন</Link>
          </Button>
          <Button asChild variant="outline" className="h-11 px-5">
            <Link href="/shop">শপে ফিরুন</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
