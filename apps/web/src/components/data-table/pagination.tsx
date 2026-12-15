'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { toBanglaDigits } from '@/lib/format';
import { PAGE_SIZES, type Pager } from '@/lib/pagination';

/** Under an admin list: rows per page, which rows are shown, and the previous/next page. */
export function Pagination<T>({
  pager,
  pageSize,
  onPageSizeChange,
}: {
  pager: Pager<T>;
  pageSize: number;
  onPageSizeChange: (size: number) => void;
}) {
  const { from, to, index, canPrev, canNext, prev, next, loadingNext, nextFailed } = pager;
  return (
    <nav
      aria-label="পেজ"
      className="flex flex-col gap-3 border-t pt-3 text-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <label className="flex items-center gap-2 text-muted-foreground">
        প্রতি পেজে
        <Select
          className="h-9 w-20"
          value={pageSize}
          onChange={(event) => onPageSizeChange(Number(event.target.value))}
        >
          {PAGE_SIZES.map((size) => (
            <option key={size} value={size}>
              {toBanglaDigits(size)}
            </option>
          ))}
        </Select>
      </label>
      <div className="flex items-center justify-between gap-3 sm:justify-end">
        <p aria-live="polite" className="text-muted-foreground">
          {nextFailed ? (
            <span className="text-destructive">পরের পেজ আনা যায়নি</span>
          ) : (
            <>
              {toBanglaDigits(from)}–{toBanglaDigits(to)} · পেজ {toBanglaDigits(index + 1)}
            </>
          )}
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="h-9 px-3"
            disabled={!canPrev || loadingNext}
            onClick={prev}
          >
            <ChevronLeft aria-hidden />
            আগের
          </Button>
          <Button
            variant="outline"
            className="h-9 px-3"
            disabled={!canNext || loadingNext}
            onClick={next}
          >
            {loadingNext ? 'আনা হচ্ছে…' : nextFailed ? 'আবার চেষ্টা' : 'পরের'}
            <ChevronRight aria-hidden />
          </Button>
        </div>
      </div>
    </nav>
  );
}
