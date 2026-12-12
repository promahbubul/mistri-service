'use client';

import { ORDER_MAX_QUANTITY, toBanglaDigits } from '@mistri/shared';
import { Minus, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toAsciiDigits } from '@/features/commissions/schemas';

/** − 2 +, and the number can be typed too (20 metres of wire). Bangla or English digits. */
export function QuantityInput({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1">
      <Button
        type="button"
        variant="outline"
        className="size-11"
        aria-label="কমান"
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
      >
        <Minus aria-hidden />
      </Button>
      <Input
        // A new key shows the number that was accepted, whatever had been typed.
        key={value}
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        defaultValue={toBanglaDigits(value)}
        maxLength={3}
        className="h-11 w-14 bg-card text-center"
        onFocus={(event) => event.target.select()}
        onBlur={(event) => {
          const typed = Number(toAsciiDigits(event.target.value));
          if (Number.isInteger(typed) && typed >= 1) {
            const next = Math.min(typed, ORDER_MAX_QUANTITY);
            event.target.value = toBanglaDigits(next);
            if (next !== value) onChange(next);
          } else {
            event.target.value = toBanglaDigits(value);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
      />
      <Button
        type="button"
        variant="outline"
        className="size-11"
        aria-label="বাড়ান"
        disabled={value >= ORDER_MAX_QUANTITY}
        onClick={() => onChange(value + 1)}
      >
        <Plus aria-hidden />
      </Button>
    </div>
  );
}
