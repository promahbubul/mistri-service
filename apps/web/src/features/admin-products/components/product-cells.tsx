'use client';

import type { AdminProduct } from '@/contracts';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { toApiError } from '@/lib/api-error';

import { useUpdateProduct } from '../hooks';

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

/** "বদলান" opens the form in a side panel, so the admin keeps their place in the list. */
export function ProductEditButton({ product }: { product: AdminProduct }) {
  const [editing, setEditing] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        className="h-10 px-3"
        aria-label={`${product.nameBn} বদলান`}
        onClick={() => setEditing(true)}
      >
        <Pencil aria-hidden />
        বদলান
      </Button>
      <FormDialog
        open={editing}
        onOpenChange={setEditing}
        side="right"
        title="পণ্য বদলান"
        description={product.nameBn}
      >
        <ProductForm product={product} onClose={() => setEditing(false)} />
      </FormDialog>
    </>
  );
}
