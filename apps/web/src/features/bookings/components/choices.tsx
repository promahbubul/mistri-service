import { Chip } from './chip';

/** The value and its text; undefined = no filter. */
export type Choice<T> = readonly [T | undefined, string];

/** One filter as a row of pills with its name in front. */
export function Choices<T extends boolean | number | string>({
  label,
  choices,
  value,
  onChange,
}: {
  label: string;
  choices: readonly Choice<T>[];
  value: T | undefined;
  onChange: (value: T | undefined) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span aria-hidden className="w-12 text-sm text-muted-foreground">
        {label}
      </span>
      {choices.map(([choice, text]) => (
        <Chip key={String(choice)} selected={value === choice} onClick={() => onChange(choice)}>
          {text}
        </Chip>
      ))}
    </div>
  );
}
