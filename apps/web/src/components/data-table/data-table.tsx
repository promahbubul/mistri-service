'use client';

import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

export type { ColumnDef } from '@tanstack/react-table';

/** Extra column settings: right-aligned numbers, and columns hidden below `lg`. */
declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData, TValue> {
    align?: 'start' | 'end';
    /** Shown only on wide screens (lg and up). */
    wide?: boolean;
  }
}

export interface DataTableProps<TData> {
  columns: ColumnDef<TData, never>[];
  data: TData[];
  getRowId: (row: TData) => string;
  /** What the table lists, for screen readers: e.g. "বুকিং". */
  label: string;
  /** Clicking a row opens this page. The first cell should hold a real link too. */
  rowHref?: (row: TData) => string;
  /** Below `md` each row shows as this card instead of a table row. */
  renderCard: (row: TData) => ReactNode;
  initialSorting?: SortingState;
}

/**
 * Admin lists: a sortable table on wide screens and the card list on phones. Sorting works on
 * the rows already loaded; the API pages and filters.
 */
export function DataTable<TData>({
  columns,
  data,
  getRowId,
  label,
  rowHref,
  renderCard,
  initialSorting = [],
}: DataTableProps<TData>) {
  const router = useRouter();
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const table = useReactTable({
    data,
    // Each column has its own value type; the table itself does not care which.
    columns: columns as unknown as ColumnDef<TData>[],
    state: { sorting },
    onSortingChange: setSorting,
    getRowId: (row) => getRowId(row),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });
  const rows = table.getRowModel().rows;

  return (
    <>
      <ul aria-label={label} className="flex flex-col gap-3 md:hidden">
        {rows.map((row) => (
          <li key={row.id}>{renderCard(row.original)}</li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-xl border bg-card shadow-soft md:block">
        <table className="w-full text-sm">
          <caption className="sr-only">{label}</caption>
          <thead className="sticky top-0 bg-muted/50 text-left text-muted-foreground">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id} className="border-b">
                {group.headers.map((header) => {
                  const meta = header.column.columnDef.meta;
                  const sorted = header.column.getIsSorted();
                  const canSort = header.column.getCanSort();
                  const content = header.isPlaceholder
                    ? null
                    : flexRender(header.column.columnDef.header, header.getContext());
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={
                        sorted === 'asc'
                          ? 'ascending'
                          : sorted === 'desc'
                            ? 'descending'
                            : undefined
                      }
                      className={cn(
                        'px-4 py-3 font-medium whitespace-nowrap',
                        meta?.align === 'end' && 'text-right',
                        meta?.wide && 'hidden lg:table-cell',
                      )}
                    >
                      {canSort ? (
                        <button
                          type="button"
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-1 rounded hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                            sorted && 'text-foreground',
                          )}
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          {content}
                          {sorted === 'asc' ? (
                            <ArrowUp className="size-3.5" aria-hidden />
                          ) : sorted === 'desc' ? (
                            <ArrowDown className="size-3.5" aria-hidden />
                          ) : (
                            <ChevronsUpDown className="size-3.5 opacity-50" aria-hidden />
                          )}
                        </button>
                      ) : (
                        content
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {rows.map((row) => {
              const href = rowHref?.(row.original);
              return (
                <tr
                  key={row.id}
                  className={cn(
                    'border-b transition-colors last:border-0 hover:bg-muted/40',
                    href && 'cursor-pointer',
                  )}
                  onClick={
                    href
                      ? (event) => {
                          const target = event.target as HTMLElement;
                          // A dialog opened from the row is portalled out, but React still
                          // bubbles its clicks here.
                          if (!event.currentTarget.contains(target)) return;
                          // Buttons, links and switches inside the row do their own thing.
                          if (target.closest('a,button,input,label')) return;
                          // A detail panel (`?view=`) opens over the list where it is.
                          router.push(href, { scroll: !href.includes('?') });
                        }
                      : undefined
                  }
                >
                  {row.getVisibleCells().map((cell) => {
                    const meta = cell.column.columnDef.meta;
                    return (
                      <td
                        key={cell.id}
                        className={cn(
                          'px-4 py-3 align-middle',
                          meta?.align === 'end' && 'text-right',
                          meta?.wide && 'hidden lg:table-cell',
                        )}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Loading rows in the shape of the table (and of the cards on phones). */
export function DataTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-busy className="flex flex-col gap-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-14 animate-pulse rounded-lg bg-muted" />
      ))}
      <span className="sr-only">আনা হচ্ছে…</span>
    </div>
  );
}
