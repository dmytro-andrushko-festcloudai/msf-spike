'use client';

export interface DefaultOptionFieldProps {
  value: string | undefined;
  options: string[];
  onChange(next: string | undefined): void;
}

/** Picks the option that is chosen at the start from the options themselves, so it can never name one that does not exist. */
export function DefaultOptionField({ value, options, onChange }: DefaultOptionFieldProps) {
  return (
    <select aria-label="Picked at the start" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)}>
      <option value="">Nothing picked</option>
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  );
}
