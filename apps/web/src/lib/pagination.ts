'use client';

import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query';
import { useState, useSyncExternalStore } from 'react';

/** How many rows an admin list shows at once. The api allows up to 100. */
export const PAGE_SIZES = [10, 20, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 20;

const STORAGE_KEY = 'mistri.admin.page-size';
const listeners = new Set<() => void>();

function readPageSize(): number {
  const stored = Number(window.localStorage.getItem(STORAGE_KEY));
  return (PAGE_SIZES as readonly number[]).includes(stored) ? stored : DEFAULT_PAGE_SIZE;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The admin's chosen page size, the same on every list and remembered on this browser. */
export function usePageSize() {
  const pageSize = useSyncExternalStore(subscribe, readPageSize, () => DEFAULT_PAGE_SIZE);
  const setPageSize = (next: number) => {
    window.localStorage.setItem(STORAGE_KEY, String(next));
    listeners.forEach((listener) => listener());
  };
  return [pageSize, setPageSize] as const;
}

type CursorPage<T> = { data: T[]; meta: { nextCursor: string | null } };

export interface Pager<T> {
  /** The rows of the page on screen. */
  rows: T[];
  /** 0-based. */
  index: number;
  /** 1-based number of the first and last row on screen; 0 when there are none. */
  from: number;
  to: number;
  canPrev: boolean;
  canNext: boolean;
  prev: () => void;
  next: () => void;
  loadingNext: boolean;
  nextFailed: boolean;
}

/**
 * Page by page over a cursor list. The infinite query is the cache: "পরের" fetches the next
 * cursor once, "আগের" shows a page already loaded. `resetKey` (the filter) going to another
 * value starts again on page 1.
 */
export function usePager<T>(
  list: UseInfiniteQueryResult<InfiniteData<CursorPage<T>>>,
  resetKey: unknown,
): Pager<T> {
  const key = JSON.stringify(resetKey);
  const [state, setState] = useState({ key, index: 0 });
  const pages = list.data?.pages ?? [];
  const wanted = state.key === key ? state.index : 0;
  const index = Math.max(0, Math.min(wanted, pages.length - 1));
  const rows = pages[index]?.data ?? [];
  const before = pages.slice(0, index).reduce((sum, page) => sum + page.data.length, 0);

  const next = () => {
    if (index < pages.length - 1) {
      setState({ key, index: index + 1 });
      return;
    }
    void list.fetchNextPage().then((result) => {
      if (!result.isError) setState({ key, index: index + 1 });
    });
  };

  return {
    rows,
    index,
    from: rows.length ? before + 1 : 0,
    to: before + rows.length,
    canPrev: index > 0,
    canNext: index < pages.length - 1 || Boolean(list.hasNextPage),
    prev: () => setState({ key, index: Math.max(0, index - 1) }),
    next,
    loadingNext: list.isFetchingNextPage,
    nextFailed: list.isFetchNextPageError,
  };
}
