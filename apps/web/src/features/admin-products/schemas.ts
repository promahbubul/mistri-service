import {
  createProductBodySchema,
  PRODUCT_IMAGES_MAX,
  PRODUCT_IMAGES_MIN,
  PRODUCT_MAX_STOCK,
  toBanglaDigits,
  type AdminProduct,
  type CreateProductData,
  type UpdateProductBody,
} from '@mistri/shared';
import { z } from 'zod';

import { hundredths, typed, UP_TO_2_DECIMALS } from '@/features/admin-settings/schemas';
import type { UploadedPhoto } from '@/lib/upload';

const api = createProductBodySchema.shape;
const SORT_ORDER_MAX = 10_000;

/** A whole number typed in Bangla or English digits. */
const wholeNumber = (max: number, label: string) =>
  typed(/^\d{1,9}$/, `${label} পূর্ণ সংখ্যায় লিখুন`)
    .transform(Number)
    .pipe(z.number().max(max, `${label} ${toBanglaDigits(max)}-এর বেশি দেওয়া যাবে না`));

/** Price in taka and the numbers are typed; the output is the api's (its own limits). */
export const productFormSchema = z.object({
  nameBn: api.nameBn,
  description: api.description.unwrap().unwrap(),
  price: typed(UP_TO_2_DECIMALS, 'দাম সংখ্যায় লিখুন, যেমন ৩৫ বা ৩৫.৫০')
    .transform(hundredths)
    .pipe(api.price),
  unit: api.unit,
  stock: wholeNumber(PRODUCT_MAX_STOCK, 'স্টক'),
  sortOrder: wholeNumber(SORT_ORDER_MAX, 'ক্রম'),
  isActive: z.boolean(),
  skillIds: api.skillIds,
  images: z
    .custom<UploadedPhoto[]>()
    .refine((images) => images.length >= PRODUCT_IMAGES_MIN, 'অন্তত একটা ছবি দিন')
    .refine(
      (images) => images.length <= PRODUCT_IMAGES_MAX,
      `সর্বোচ্চ ${toBanglaDigits(PRODUCT_IMAGES_MAX)}টা ছবি`,
    ),
});
export type ProductFormValues = z.input<typeof productFormSchema>;
export type ProductFormData = z.output<typeof productFormSchema>;

export const NEW_PRODUCT: ProductFormValues = {
  nameBn: '',
  description: '',
  price: '',
  unit: 'PIECE',
  stock: '',
  sortOrder: '0',
  isActive: true,
  skillIds: [],
  images: [],
};

export const toFormValues = (product: AdminProduct): ProductFormValues => ({
  nameBn: product.nameBn,
  description: product.description ?? '',
  price: String(product.price / 100),
  unit: product.unit,
  stock: String(product.stock),
  sortOrder: String(product.sortOrder),
  isActive: product.isActive,
  skillIds: product.skills.map((skill) => skill.id),
  images: product.images.map(({ key, url }) => ({ key, previewUrl: url })),
});

export const toProductBody = ({ images, ...fields }: ProductFormData): CreateProductData => ({
  ...fields,
  imageKeys: images.map((image) => image.key),
});

/**
 * Only what differs. Stock above all: orders take from it while the form is open, and sending the
 * old number back would undo that. Null when nothing changed.
 */
export function changedProduct(
  saved: AdminProduct,
  next: CreateProductData,
): UpdateProductBody | null {
  const before: CreateProductData = {
    nameBn: saved.nameBn,
    description: saved.description,
    price: saved.price,
    unit: saved.unit,
    stock: saved.stock,
    sortOrder: saved.sortOrder,
    isActive: saved.isActive,
    skillIds: saved.skills.map((skill) => skill.id),
    imageKeys: saved.images.map((image) => image.key),
  };
  // The order of the pictures matters, the order of the categories does not.
  const text = (data: CreateProductData, field: keyof CreateProductData) =>
    JSON.stringify(field === 'skillIds' ? [...data.skillIds].sort((a, b) => a - b) : data[field]);
  const changed = (Object.keys(before) as (keyof CreateProductData)[]).filter(
    (field) => text(before, field) !== text(next, field),
  );
  if (changed.length === 0) return null;
  return Object.fromEntries(changed.map((field) => [field, next[field]])) as UpdateProductBody;
}

/** Where an api field error ("imageKeys.2") belongs on the form. */
export function formField(path: string): keyof ProductFormValues | null {
  const field = path.split('.')[0] ?? '';
  if (field === 'imageKeys') return 'images';
  return field in NEW_PRODUCT ? (field as keyof ProductFormValues) : null;
}

/** The same list with one item moved a place forward; the first picture is the cover. */
export function moveForward<T>(items: readonly T[], index: number): T[] {
  const moved = items[index];
  if (index <= 0 || moved === undefined) return [...items];
  const rest = items.filter((_, i) => i !== index);
  return [...rest.slice(0, index - 1), moved, ...rest.slice(index - 1)];
}
