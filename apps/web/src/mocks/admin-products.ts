/**
 * Fake admin product routes for the MSW handlers: GET and POST /admin/products, PATCH
 * and DELETE /admin/products/:id. Rules come from src/contracts, like the api.
 */
import {
  adminListProductsQuerySchema,
  adminProductSchema,
  createProductBodySchema,
  dataResponse,
  isUploadKeyOwnedBy,
  paginatedResponse,
  SHOP_ERROR_MESSAGES,
  updateProductBodySchema,
  type AdminProduct,
} from '@/contracts';

import { fail, ok, page, uploadUrl, validationError, type MockResult } from './bookings';
import { MOCK_SKILLS } from './catalog-data';
import { matchingProducts, MOCK_OWN_STORE } from './shop';

type Issues = Parameters<typeof validationError>[0];
const issue = (path: (string | number)[], message: string): Issues => [
  { code: 'custom', path, message, input: undefined },
];

const skillsOf = (ids: readonly number[]) => MOCK_SKILLS.filter((skill) => ids.includes(skill.id));

/** Skills that exist, and pictures that are on the product already or uploaded by this admin. */
function problems(
  data: { skillIds?: number[]; imageKeys?: string[] },
  adminId: string,
  existing: AdminProduct['images'],
): Issues | null {
  const { skillIds, imageKeys } = data;
  if (skillIds && skillsOf(skillIds).length !== skillIds.length) {
    return issue(['skillIds'], 'একটা বিভাগ পাওয়া যায়নি');
  }
  const foreign = (imageKeys ?? []).findIndex(
    (key) =>
      !existing.some((image) => image.key === key) && !isUploadKeyOwnedBy(key, 'PRODUCT', adminId),
  );
  return foreign === -1 ? null : issue(['imageKeys', foreign], 'ছবিটা আবার আপলোড করুন');
}

const imagesOf = (keys: readonly string[], existing: AdminProduct['images']) =>
  keys.map((key) => existing.find((image) => image.key === key) ?? { key, url: uploadUrl(key) });

function create(body: unknown, adminId: string, products: AdminProduct[]): MockResult {
  const parsed = createProductBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { skillIds, imageKeys, ...fields } = parsed.data;
  const wrong = problems(parsed.data, adminId, []);
  if (wrong) return validationError(wrong);
  const now = new Date().toISOString();
  const product: AdminProduct = {
    id: crypto.randomUUID(),
    ...fields,
    skills: skillsOf(skillIds),
    store: MOCK_OWN_STORE,
    images: imagesOf(imageKeys, []),
    createdAt: now,
    updatedAt: now,
  };
  products.push(product);
  return ok(dataResponse(adminProductSchema), { data: product }, 201);
}

function update(id: string, body: unknown, adminId: string, products: AdminProduct[]): MockResult {
  const parsed = updateProductBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const index = products.findIndex((product) => product.id === id);
  const saved = products[index];
  if (!saved) return fail(404, 'PRODUCT_NOT_FOUND', SHOP_ERROR_MESSAGES.PRODUCT_NOT_FOUND);
  const { skillIds, imageKeys, ...fields } = parsed.data;
  const wrong = problems(parsed.data, adminId, saved.images);
  if (wrong) return validationError(wrong);
  // A new object: the starting products are shared between tests.
  const product: AdminProduct = {
    ...saved,
    ...fields,
    skills: skillIds ? skillsOf(skillIds) : saved.skills,
    images: imageKeys ? imagesOf(imageKeys, saved.images) : saved.images,
    updatedAt: new Date().toISOString(),
  };
  products[index] = product;
  return ok(dataResponse(adminProductSchema), { data: product });
}

export function adminProductRoute(
  method: string,
  id: string,
  body: unknown,
  query: Record<string, unknown>,
  adminId: string,
  products: AdminProduct[],
  ordered: boolean,
): MockResult {
  if (method === 'DELETE') {
    const index = products.findIndex((product) => product.id === id);
    if (index < 0) return fail(404, 'PRODUCT_NOT_FOUND', SHOP_ERROR_MESSAGES.PRODUCT_NOT_FOUND);
    if (ordered) {
      return fail(409, 'CONFLICT', 'এই পণ্যের অর্ডার আছে, তাই মোছা যাবে না। চাইলে বন্ধ রাখুন।');
    }
    products.splice(index, 1);
    return { status: 204, body: null };
  }
  if (method === 'PATCH') return update(id, body, adminId, products);
  if (method === 'POST') return create(body, adminId, products);
  const parsed = adminListProductsQuerySchema.safeParse(query);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { isActive } = parsed.data;
  const rows = matchingProducts(products, parsed.data).filter(
    (product) => isActive === undefined || product.isActive === isActive,
  );
  return ok(paginatedResponse(adminProductSchema), page(rows, parsed.data));
}
