/**
 * Fake shop for the mock API: products of the platform (decision 0006), with drawn pictures. The
 * admin changes them through admin-products.ts.
 */
import {
  buildUploadKey,
  dataResponse,
  DEFAULT_SHOP_DELIVERY_FEE,
  listProductsQuerySchema,
  paginatedResponse,
  productSchema,
  type AdminProduct,
  type ListProductsQuery,
  type ProductUnit,
  type ShopSettings,
} from '@/contracts';

import { MOCK_SKILLS } from './catalog-data';

/** name, price in taka, unit, stock, skill ids, number of pictures, description */
type Seed = [string, number, ProductUnit, number, number[], number, string?];

const SEEDS: Seed[] = [
  [
    'ইলেকট্রিক তার ১.৫ মিমি',
    35,
    'METER',
    400,
    [1],
    3,
    'তামার তার, বাতি আর ফ্যানের লাইনের জন্য।\nমিটার হিসেবে কেটে দেওয়া হয়।',
  ],
  ['ইলেকট্রিক তার ২.৫ মিমি', 58, 'METER', 250, [1, 6], 1, 'সকেট আর ফ্রিজের লাইনের জন্য।'],
  ['এক গ্যাং সুইচ', 45, 'PIECE', 120, [1], 2],
  ['LED বাল্ব ১২ ওয়াট', 180, 'PIECE', 60, [1], 1, 'সাদা আলো, বি২২ হোল্ডার।'],
  ['সিলিং ফ্যানের রেগুলেটর', 220, 'PIECE', 3, [1], 1],
  ['ইলেকট্রিক টেপ', 25, 'PIECE', 0, [1, 6], 1],
  ['পিভিসি পাইপ আধা ইঞ্চি', 18, 'FOOT', 600, [2], 1, 'ঠান্ডা পানির লাইনের জন্য।'],
  ['পানির কল', 350, 'PIECE', 25, [2], 2],
  ['থ্রেড সিল টেপ', 15, 'PIECE', 5, [2], 1],
  ['সিমেন্ট', 540, 'BAG', 80, [3, 8], 1, '৫০ কেজির বস্তা।'],
  ['কর্নি', 160, 'PIECE', 18, [3, 8], 1],
  ['মাপার ফিতা ৫ মিটার', 130, 'PIECE', 40, [3, 4, 8], 1],
  ['পেরেক ২ ইঞ্চি', 140, 'KG', 30, [4], 1],
  ['হাতুড়ি', 280, 'PIECE', 2, [3, 4], 1],
  ['দেয়ালের রং, সাদা', 420, 'LITER', 45, [5], 2, 'ভেতরের দেয়ালের জন্য।'],
  ['রং করার রোলার সেট', 250, 'SET', 0, [5], 1],
];

const BACKGROUNDS = ['#e3efe8', '#fdf0df', '#e8ecf2'];

/** A plain drawing with the name on it: there are no real photos in the fake shop. */
const picture = (name: string, index: number) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="${BACKGROUNDS[index % BACKGROUNDS.length]}"/><text x="300" y="300" font-size="44" text-anchor="middle">${name}</text><text x="300" y="370" font-size="32" text-anchor="middle">${index + 1}</text></svg>`,
  )}`;

const ADMIN_ID = '0193b3c4-0000-7000-8000-000000000100';
const ADDED_AT = '2026-12-01T04:00:00.000Z';

/** Our own shop, and one other shop that the plumbing and paint products come from. */
export const MOCK_OWN_STORE: AdminProduct['store'] = { id: 1, nameBn: 'নিজের দোকান', isOwn: true };
export const MOCK_OTHER_STORE: AdminProduct['store'] = {
  id: 2,
  nameBn: 'রহিম হার্ডওয়্যার',
  isOwn: false,
};
const FROM_OTHER_STORE = new Set([6, 7, 8, 14, 15]);
/** The electric tape has no cost price, like a product added before cost prices existed. */
const NO_COST_PRICE = 5;

/** The products as they start. The handlers keep their own copy, which the admin can change. */
export const MOCK_PRODUCTS: readonly AdminProduct[] = SEEDS.map(
  ([nameBn, taka, unit, stock, skillIds, pictures, description], index) => ({
    id: `0193b3c4-0000-7000-8000-000000009${String(index + 1).padStart(3, '0')}`,
    nameBn,
    description: description ?? null,
    price: taka * 100,
    costPrice: index === NO_COST_PRICE ? null : taka * 80,
    unit,
    stock,
    images: Array.from({ length: pictures }, (_, n) => ({
      key: buildUploadKey(
        'PRODUCT',
        ADMIN_ID,
        `0193b3c4-0000-7000-8000-0000000${String(index + 1).padStart(3, '0')}${String(n + 1).padStart(2, '0')}`,
      ),
      url: picture(nameBn, n),
    })),
    skills: MOCK_SKILLS.filter((skill) => skillIds.includes(skill.id)),
    store: FROM_OTHER_STORE.has(index) ? MOCK_OTHER_STORE : MOCK_OWN_STORE,
    isActive: true,
    sortOrder: (index + 1) * 10,
    createdAt: ADDED_AT,
    updatedAt: ADDED_AT,
  }),
);

/** Changed in place by the admin's settings page. */
export const MOCK_SHOP_SETTINGS: ShopSettings = { homeDeliveryFee: DEFAULT_SHOP_DELIVERY_FEE };
export const resetMockShopSettings = () => {
  MOCK_SHOP_SETTINGS.homeDeliveryFee = DEFAULT_SHOP_DELIVERY_FEE;
};

/** What both product lists (the shop's and the admin's) filter by, in the api's order. */
export const matchingProducts = (
  products: readonly AdminProduct[],
  { skill, q, inStock }: Pick<ListProductsQuery, 'skill' | 'q' | 'inStock'>,
) =>
  products
    .filter(
      (product) =>
        (skill === undefined || product.skills.some((s) => s.id === skill)) &&
        (q === undefined || product.nameBn.toLowerCase().includes(q.toLowerCase())) &&
        (inStock === undefined || product.stock > 0 === inStock),
    )
    .sort((a, b) => a.sortOrder - b.sortOrder || a.nameBn.localeCompare(b.nameBn, 'bn'));

/** GET /products; `null` when the query is not allowed. */
export function productPage(products: readonly AdminProduct[], search: Record<string, string>) {
  const parsed = listProductsQuerySchema.safeParse(search);
  if (!parsed.success) return null;
  const { cursor, limit } = parsed.data;
  const rows = matchingProducts(products, parsed.data).filter((product) => product.isActive);
  const start = Number(cursor ?? 0);
  const end = start + limit;
  return paginatedResponse(productSchema).parse({
    data: rows.slice(start, end),
    meta: { nextCursor: end < rows.length ? String(end) : null },
  });
}

/** GET /products/:id; `null` when no such product is on sale. */
export function productById(products: readonly AdminProduct[], id: string) {
  const product = products.find((item) => item.id === id && item.isActive);
  return product ? dataResponse(productSchema).parse({ data: product }) : null;
}
