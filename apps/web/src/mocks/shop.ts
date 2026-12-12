/** Fake shop for the mock API: products of the platform (decision 0006), with drawn pictures. */
import {
  dataResponse,
  DEFAULT_SHOP_DELIVERY_FEE,
  listProductsQuerySchema,
  paginatedResponse,
  productSchema,
  type Product,
  type ProductUnit,
  type ShopSettings,
} from '@mistri/shared';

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

export const MOCK_PRODUCTS: Product[] = SEEDS.map(
  ([nameBn, taka, unit, stock, skillIds, pictures, description], index) => ({
    id: `0193b3c4-0000-7000-8000-000000009${String(index + 1).padStart(3, '0')}`,
    nameBn,
    description: description ?? null,
    price: taka * 100,
    unit,
    stock,
    images: Array.from({ length: pictures }, (_, n) => ({
      key: `mock/product/${index + 1}-${n + 1}`,
      url: picture(nameBn, n),
    })),
    skills: MOCK_SKILLS.filter((skill) => skillIds.includes(skill.id)),
  }),
);

export const MOCK_SHOP_SETTINGS: ShopSettings = { homeDeliveryFee: DEFAULT_SHOP_DELIVERY_FEE };

/** GET /products; `null` when the query is not allowed. */
export function productPage(search: Record<string, string>) {
  const parsed = listProductsQuerySchema.safeParse(search);
  if (!parsed.success) return null;
  const { skill, q, inStock, cursor, limit } = parsed.data;
  const rows = MOCK_PRODUCTS.filter(
    (product) =>
      (skill === undefined || product.skills.some((s) => s.id === skill)) &&
      (q === undefined || product.nameBn.toLowerCase().includes(q.toLowerCase())) &&
      (inStock === undefined || product.stock > 0 === inStock),
  );
  const start = Number(cursor ?? 0);
  const end = start + limit;
  return paginatedResponse(productSchema).parse({
    data: rows.slice(start, end),
    meta: { nextCursor: end < rows.length ? String(end) : null },
  });
}

/** GET /products/:id; `null` when no such product is on sale. */
export function productById(id: string) {
  const product = MOCK_PRODUCTS.find((item) => item.id === id);
  return product ? dataResponse(productSchema).parse({ data: product }) : null;
}
