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
  type Role,
} from '@/contracts';

import { fail, ok, page, uploadUrl, validationError, type MockResult } from './bookings';
import { MOCK_SKILLS } from './catalog-data';
import { activeMockStore } from './admin-stores';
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

/** The store a product is put in, or null when it is unknown or switched off. */
function storeOf(storeId: number | undefined, current: AdminProduct['store']) {
  if (storeId === undefined || storeId === current.id) return current;
  const store = activeMockStore(storeId);
  return store && { id: store.id, nameBn: store.nameBn, isOwn: store.isOwn };
}

const badStore = () => validationError(issue(['storeId'], 'দোকানটি পাওয়া যায়নি বা বন্ধ আছে'));
const costForbidden = () => fail(403, 'FORBIDDEN', 'কেনা দাম শুধু অ্যাডমিন দিতে পারেন');

/** The cost price reaches only an ADMIN, as from the api. */
const asSeenBy = (product: AdminProduct, role: Role): AdminProduct => {
  if (role === 'ADMIN') return product;
  const rest = { ...product };
  delete rest.costPrice;
  return rest;
};

const imagesOf = (keys: readonly string[], existing: AdminProduct['images']) =>
  keys.map((key) => existing.find((image) => image.key === key) ?? { key, url: uploadUrl(key) });

function create(body: unknown, adminId: string, role: Role, products: AdminProduct[]): MockResult {
  const parsed = createProductBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { skillIds, imageKeys, storeId, costPrice, ...fields } = parsed.data;
  if (costPrice != null && role !== 'ADMIN') return costForbidden();
  const store = storeOf(storeId, MOCK_OWN_STORE);
  if (!store) return badStore();
  const wrong = problems(parsed.data, adminId, []);
  if (wrong) return validationError(wrong);
  const now = new Date().toISOString();
  const product: AdminProduct = {
    id: crypto.randomUUID(),
    ...fields,
    costPrice: costPrice ?? null,
    skills: skillsOf(skillIds),
    store,
    images: imagesOf(imageKeys, []),
    createdAt: now,
    updatedAt: now,
  };
  products.push(product);
  return ok(dataResponse(adminProductSchema), { data: asSeenBy(product, role) }, 201);
}

function update(
  id: string,
  body: unknown,
  adminId: string,
  role: Role,
  products: AdminProduct[],
): MockResult {
  const parsed = updateProductBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const index = products.findIndex((product) => product.id === id);
  const saved = products[index];
  if (!saved) return fail(404, 'PRODUCT_NOT_FOUND', SHOP_ERROR_MESSAGES.PRODUCT_NOT_FOUND);
  const { skillIds, imageKeys, storeId, ...fields } = parsed.data;
  if (fields.costPrice !== undefined && role !== 'ADMIN') return costForbidden();
  const store = storeOf(storeId, saved.store);
  if (!store) return badStore();
  const wrong = problems(parsed.data, adminId, saved.images);
  if (wrong) return validationError(wrong);
  // A new object: the starting products are shared between tests.
  const product: AdminProduct = {
    ...saved,
    ...fields,
    store,
    skills: skillIds ? skillsOf(skillIds) : saved.skills,
    images: imageKeys ? imagesOf(imageKeys, saved.images) : saved.images,
    updatedAt: new Date().toISOString(),
  };
  products[index] = product;
  return ok(dataResponse(adminProductSchema), { data: asSeenBy(product, role) });
}

export function adminProductRoute(
  method: string,
  id: string,
  body: unknown,
  query: Record<string, unknown>,
  adminId: string,
  role: Role,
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
  if (method === 'PATCH') return update(id, body, adminId, role, products);
  if (method === 'POST') return create(body, adminId, role, products);
  const parsed = adminListProductsQuerySchema.safeParse(query);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { isActive, storeId } = parsed.data;
  const rows = matchingProducts(products, parsed.data)
    .filter(
      (product) =>
        (isActive === undefined || product.isActive === isActive) &&
        (storeId === undefined || product.store.id === storeId),
    )
    .map((product) => asSeenBy(product, role));
  return ok(paginatedResponse(adminProductSchema), page(rows, parsed.data));
}
