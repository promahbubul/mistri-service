'use client';

import type { AdminProduct } from '@/contracts';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { DeleteButton } from '@/components/form/delete-button';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { toApiError } from '@/lib/api-error';

import { useDeleteProduct, useUpdateProduct } from '../hooks';

import { ProductForm } from './product-form';

/** Shows or hides the product in the shop, at once. */
export function ProductActiveSwitch({ product }: { product: AdminProduct }) {
  const update = useUpdateProduct();
  const isActive =
    (update.isPending ? update.variables.body.isActive : undefined) ?? product.isActive;
  const toggle = (next: boolean) =>
    update.mutate(
      { id: product.id, body: { isActive: next } },
      { onError: (error) => toast.error(toApiError(error).message) },
    );

  return (
    <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
      <Switch
        checked={isActive}
        disabled={update.isPending}
        aria-label={`${product.nameBn} শপে চালু`}
        onCheckedChange={toggle}
      />
      {isActive ? 'চালু' : 'বন্ধ'}
    </label>
  );
}

/** "বদলান" opens the form in a window, so the admin keeps their place in the list. */
export function ProductButtons({ product }: { product: AdminProduct }) {
  const [editing, setEditing] = useState(false);
  const remove = useDeleteProduct();
  return (
    <span className="inline-flex items-center gap-1">
      <Button
        variant="outline"
        className="h-10 px-3"
        aria-label={`${product.nameBn} বদলান`}
        onClick={() => setEditing(true)}
      >
        <Pencil aria-hidden />
        বদলান
      </Button>
      <DeleteButton
        name={product.nameBn}
        note="পণ্য আর তার ছবি একেবারে মুছে যাবে, আর ফেরানো যাবে না। অর্ডার হয়ে থাকলে মোছা যায় না, শুধু বন্ধ রাখা যায়।"
        onDelete={() => remove.mutateAsync(product.id)}
      />
      <FormDialog
        open={editing}
        onOpenChange={setEditing}
        wide
        title="পণ্য বদলান"
        description={product.nameBn}
      >
        <ProductForm product={product} onClose={() => setEditing(false)} />
      </FormDialog>
    </span>
  );
}
