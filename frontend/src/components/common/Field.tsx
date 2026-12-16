import React, { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ControlProps {
  id: string;
  className: string;
  'aria-describedby': string | undefined;
  'aria-invalid': true | undefined;
}

interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  className?: string;
  /** Receives the attributes that tie the control to its label, hint and error. */
  children: (control: ControlProps) => React.ReactNode;
}

export const Field: React.FC<FieldProps> = ({ label, hint, error, optional, className, children }) => {
  const id = useId();
  const note = error || hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
        {optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
      </label>
      {children({
        id,
        className: 'control',
        'aria-describedby': note ? `${id}-note` : undefined,
        'aria-invalid': error ? true : undefined,
      })}
      {note && (
        <p
          id={`${id}-note`}
          className={cn('mt-1.5 text-[0.8125rem]', error ? 'font-medium text-bad' : 'text-muted-foreground')}
        >
          {note}
        </p>
      )}
    </div>
  );
};

type PasswordFieldProps = Omit<FieldProps, 'children' | 'optional'> &
  Pick<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'autoComplete' | 'name'>;

export const PasswordField: React.FC<PasswordFieldProps> = ({ label, hint, error, className, ...input }) => {
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(control) => (
        <div className="relative">
          <input {...control} {...input} required type={visible ? 'text' : 'password'} style={{ paddingRight: '3rem' }} />
          <button
            type="button"
            aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
            onClick={() => setVisible((v) => !v)}
            className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
          >
            {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
      )}
    </Field>
  );
};

interface ChoiceGroupProps<T extends string | number> {
  legend: string;
  hideLegend?: boolean;
  options: ReadonlyArray<{ value: T; label: string; disabled?: boolean }>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** A row of mutually exclusive choices: real radio buttons, so arrow keys work. */
export function ChoiceGroup<T extends string | number>({
  legend,
  hideLegend,
  options,
  value,
  onChange,
  className,
}: ChoiceGroupProps<T>) {
  const name = useId();
  return (
    <fieldset className={cn('min-w-0', className)}>
      <legend className={hideLegend ? 'sr-only' : 'mb-1.5 text-sm font-medium'}>{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              'relative inline-flex min-h-11 items-center justify-center rounded-md border px-4 text-[0.9375rem] font-semibold transition-colors',
              'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
              option.value === value
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-control bg-background text-foreground hover:border-foreground',
              option.disabled && 'cursor-not-allowed border-dashed text-muted-foreground hover:border-border-strong',
            )}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={option.value === value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
