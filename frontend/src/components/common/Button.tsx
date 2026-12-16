import React from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { cn } from '@/lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';
export type ButtonSize = 'sm' | 'md';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'border-primary bg-primary text-primary-foreground hover:bg-primary-hover',
  secondary: 'border-foreground bg-background text-foreground hover:bg-foreground hover:text-background',
  ghost: 'border-transparent bg-transparent text-foreground hover:bg-muted',
  danger: 'border-bad-border bg-background text-bad hover:bg-bad-bg',
  accent:
    'border-campus-accent bg-campus-accent text-accent-ink hover:border-white hover:bg-white',
};

export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string) {
  return cn(
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-md border-2 text-center font-bold',
    'transition-[background-color,border-color,color,transform] duration-150 active:translate-y-px',
    'disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0',
    size === 'sm' ? 'px-4 text-[0.9375rem]' : 'px-6 text-base',
    VARIANTS[variant],
    className,
  );
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant,
  size,
  isLoading = false,
  disabled,
  type = 'button',
  className,
  children,
  ...rest
}) => (
  <button
    type={type}
    disabled={disabled || isLoading}
    aria-busy={isLoading || undefined}
    className={buttonClass(variant, size, className)}
    {...rest}
  >
    {isLoading && (
      <span
        aria-hidden="true"
        className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent"
      />
    )}
    {children}
  </button>
);

/** A link that looks like a button. Never nest a Button inside a Link. */
export const ButtonLink: React.FC<LinkProps & { variant?: ButtonVariant; size?: ButtonSize }> = ({
  variant,
  size,
  className,
  ...rest
}) => <Link className={buttonClass(variant, size, className)} {...rest} />;
