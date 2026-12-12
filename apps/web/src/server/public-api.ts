/**
 * Public API data for what search engines and link previews read: page titles and the sitemap.
 * The pages themselves still load their data in the browser. A failure here never breaks a page
 * or the build: the caller gets `null` (or fewer items) and falls back to general text.
 */
import {
  dataResponse,
  idSchema,
  paginatedResponse,
  productSchema,
  workerProfileSchema,
} from '@mistri/shared';
import { z } from 'zod';

const TIMEOUT_MS = 5_000;
const PAGE_SIZE = 100;
/** A sitemap may hold 50,000 addresses; this stops far earlier if the cursor never ends. */
const MAX_PAGES = 50;

/** `missing` = the API says there is no such item (or the id cannot be one). */
export type Lookup<T> =
  { status: 'found'; item: T } | { status: 'missing' } | { status: 'unavailable' };

/** The HTTP status and, when it is 200 and has the agreed shape, the body. */
async function get<T extends z.ZodType>(path: string, schema: T) {
  const apiUrl = process.env.API_URL;
  // The fake API only lives in the browser, so there is nothing to ask while mocking.
  if (!apiUrl || process.env.NEXT_PUBLIC_API_MOCKING === 'enabled') return null;
  try {
    const response = await fetch(new URL(`/api/v1${path}`, apiUrl), {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return { status: response.status, body: null };
    return { status: response.status, body: schema.parse(await response.json()) };
  } catch {
    return null;
  }
}

async function lookUp<T>(
  path: string,
  id: string,
  schema: z.ZodType<{ data: T }>,
): Promise<Lookup<T>> {
  if (!idSchema.safeParse(id).success) return { status: 'missing' };
  const result = await get(`${path}/${id}`, schema);
  if (result?.body) return { status: 'found', item: result.body.data };
  return { status: result?.status === 404 ? 'missing' : 'unavailable' };
}

export const lookUpWorker = (id: string) =>
  lookUp('/workers', id, dataResponse(workerProfileSchema));
export const lookUpProduct = (id: string) => lookUp('/products', id, dataResponse(productSchema));

const withId = z.object({ id: idSchema });

/** Every id of a list. `complete` is false when the API stopped answering on the way. */
async function listIds(path: string): Promise<{ ids: string[]; complete: boolean }> {
  const ids: string[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const query: URLSearchParams = new URLSearchParams({
      limit: String(PAGE_SIZE),
      ...(cursor && { cursor }),
    });
    const result = await get(`${path}?${query}`, paginatedResponse(withId));
    if (!result?.body) return { ids, complete: false };
    ids.push(...result.body.data.map((item) => item.id));
    cursor = result.body.meta.nextCursor;
    if (!cursor) break;
  }
  return { ids, complete: true };
}

/** Approved workers. */
export const listWorkerIds = () => listIds('/workers');
/** Products on sale. */
export const listProductIds = () => listIds('/products');
