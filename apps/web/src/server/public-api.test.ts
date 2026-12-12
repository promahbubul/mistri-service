import { productSchema } from '@mistri/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MOCK_WORKERS } from '@/mocks/catalog-data';
import { MOCK_PRODUCTS } from '@/mocks/shop';

import { listWorkerIds, lookUpProduct, lookUpWorker } from './public-api';

const worker = MOCK_WORKERS[0]!;
const fetchMock = vi.fn<(url: URL) => Promise<Response>>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('API_URL', 'http://api.test');
  vi.stubEnv('NEXT_PUBLIC_API_MOCKING', '');
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('lookUpWorker', () => {
  it('finds a worker', async () => {
    fetchMock.mockResolvedValue(Response.json({ data: worker }));
    expect(await lookUpWorker(worker.id)).toMatchObject({
      status: 'found',
      item: { name: worker.name },
    });
    expect(String(fetchMock.mock.calls[0]![0])).toBe(`http://api.test/api/v1/workers/${worker.id}`);
  });

  it('tells a worker who does not exist from an API that does not answer', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    expect(await lookUpWorker(worker.id)).toEqual({ status: 'missing' });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    expect(await lookUpWorker(worker.id)).toEqual({ status: 'unavailable' });
    fetchMock.mockRejectedValueOnce(new Error('down'));
    expect(await lookUpWorker(worker.id)).toEqual({ status: 'unavailable' });
    fetchMock.mockResolvedValueOnce(Response.json({ data: { name: 'x' } }));
    expect(await lookUpWorker(worker.id)).toEqual({ status: 'unavailable' });
  });

  it('does not ask the API about an id that cannot exist, or without an API', async () => {
    expect(await lookUpWorker('../admin')).toEqual({ status: 'missing' });
    vi.stubEnv('API_URL', '');
    expect(await lookUpWorker(worker.id)).toEqual({ status: 'unavailable' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('lookUpProduct', () => {
  it('reads a product by its id', async () => {
    const product = productSchema.parse(MOCK_PRODUCTS[0]);
    fetchMock.mockResolvedValue(Response.json({ data: product }));
    expect(await lookUpProduct(product.id)).toEqual({ status: 'found', item: product });
    expect(String(fetchMock.mock.calls[0]![0])).toBe(
      `http://api.test/api/v1/products/${product.id}`,
    );
  });
});

describe('listWorkerIds', () => {
  const page = (index: number, nextCursor: string | null) =>
    Response.json({ data: [MOCK_WORKERS[index]], meta: { nextCursor } });

  it('follows the cursor to the end', async () => {
    fetchMock.mockResolvedValueOnce(page(0, 'abc')).mockResolvedValueOnce(page(1, null));
    expect(await listWorkerIds()).toEqual({
      ids: [MOCK_WORKERS[0]!.id, MOCK_WORKERS[1]!.id],
      complete: true,
    });
    expect(fetchMock.mock.calls[1]![0].searchParams.get('cursor')).toBe('abc');
  });

  it('keeps what it has when the API stops answering', async () => {
    fetchMock.mockResolvedValueOnce(page(0, 'abc')).mockRejectedValueOnce(new Error('down'));
    expect(await listWorkerIds()).toEqual({ ids: [MOCK_WORKERS[0]!.id], complete: false });
  });
});
