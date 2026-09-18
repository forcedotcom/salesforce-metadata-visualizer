import { forwardRef } from 'react';
import { twMerge } from 'tailwind-merge';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'icon' | 'link' | 'pill';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
  /**
   * Extends the button's clickable hit area to fill its nearest positioned
   * ancestor via an `::after` overlay (`absolute inset-0`), turning the whole
   * surrounding element into the click target while the button stays the lone
   * semantic control. The button's own box and focus ring are unchanged —
   * only the invisible hit area grows.
   *
   * The consumer owns the boundary: set `position: relative` on the element
   * the hit area should fill, and typically pair with `tabIndex={-1}` so the
   * wrapping element is the sole focusable target (e.g. a row that is itself a
   * `treeitem`/`option`). Default off.
   *
   * Caveat (stretched-link footgun): the overlay covers the ENTIRE positioned
   * ancestor, so it will intercept clicks meant for any other interactive
   * control inside that ancestor. Only use when the boundary contains this
   * button as its sole interactive element (text/badges alongside it are fine).
   */
  fillParent?: boolean;
}

const variantDefaults: Record<ButtonVariant, Record<string, string>> = {
  primary: {
    '--btn-bg': 'var(--color-primary-action)',
    '--btn-text': 'var(--color-primary-action-foreground)',
    '--btn-hover-bg': 'var(--color-primary-action)',
    '--btn-hover-text': 'var(--color-primary-action-foreground)',
    '--btn-disabled-bg': 'var(--color-primary-action)',
    '--btn-disabled-text': 'var(--color-primary-action-foreground)',
  },
  secondary: {
    '--btn-bg': 'transparent',
    '--btn-text': 'var(--color-text-secondary)',
    '--btn-hover-bg': 'var(--color-surface-hover)',
    '--btn-hover-text': 'var(--color-text-secondary)',
    '--btn-disabled-bg': 'transparent',
    '--btn-disabled-text': 'var(--color-text-secondary)',
  },
  ghost: {
    '--btn-bg': 'transparent',
    '--btn-text': 'var(--color-text-secondary)',
    '--btn-hover-bg': 'var(--color-surface-hover)',
    '--btn-hover-text': 'var(--color-text-primary)',
    '--btn-disabled-bg': 'transparent',
    '--btn-disabled-text': 'var(--color-text-secondary)',
  },
  danger: {
    '--btn-bg': 'transparent',
    '--btn-text': 'var(--color-danger-text)',
    '--btn-hover-bg': 'var(--color-danger-bg)',
    '--btn-hover-text': 'var(--color-danger-text)',
    '--btn-disabled-bg': 'transparent',
    '--btn-disabled-text': 'var(--color-danger-text)',
  },
  icon: {
    '--btn-bg': 'transparent',
    '--btn-text': 'var(--color-text-tertiary)',
    '--btn-hover-bg': 'var(--color-surface-hover)',
    '--btn-hover-text': 'var(--color-text-primary)',
    '--btn-disabled-bg': 'transparent',
    '--btn-disabled-text': 'var(--color-text-tertiary)',
  },
  link: {
    '--btn-bg': 'transparent',
    '--btn-text': 'var(--color-interactive-text)',
    '--btn-hover-bg': 'transparent',
    '--btn-hover-text': 'var(--color-interactive-text)',
    '--btn-disabled-bg': 'transparent',
    '--btn-disabled-text': 'var(--color-interactive-text)',
  },
  pill: {
    '--btn-bg': 'transparent',
    '--btn-text': 'var(--color-text-secondary)',
    '--btn-hover-bg': 'var(--color-surface-hover)',
    '--btn-hover-text': 'var(--color-text-primary)',
    '--btn-disabled-bg': 'transparent',
    '--btn-disabled-text': 'var(--color-text-secondary)',
  },
};

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'font-medium',
  secondary: 'border border-[var(--color-border-default)] font-medium',
  ghost: '',
  danger: 'font-medium',
  icon: 'rounded-md p-1',
  link: '',
  pill: '!rounded-full',
};

const variantHoverClasses: Record<ButtonVariant, string> = {
  primary: 'hover:opacity-90',
  secondary: '',
  ghost: '',
  danger: '',
  icon: '',
  link: 'hover:underline',
  pill: '',
};

const sizeClasses: Record<ButtonSize, string> = {
  xs: 'text-sm px-2 py-0.5 rounded gap-1',
  sm: 'text-xs px-2.5 py-1 rounded-md gap-1.5',
  md: 'text-sm px-3.5 py-1.5 rounded-lg gap-2',
  lg: 'text-sm px-4 py-2.5 rounded-lg gap-2',
};

const variantSizeOverrides: Partial<Record<ButtonVariant, Record<ButtonSize, string>>> = {
  icon: { xs: 'size-5', sm: 'size-6', md: 'size-7', lg: 'size-8' },
  link: { xs: 'text-xs gap-1', sm: 'text-sm gap-1', md: 'text-sm gap-1', lg: 'text-sm gap-1.5' },
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', loading, icon, fillParent, disabled, className, style, children, type = 'button', ...props }, ref) => {
    const defaults = variantDefaults[variant];
    const mergedStyle: React.CSSProperties = { ...defaults, ...style } as React.CSSProperties;

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        style={mergedStyle}
        // twMerge resolves Tailwind conflicts last-wins, so a caller's `className`
        // reliably overrides the base/variant/size defaults (e.g. `justify-start`
        // beats the base `justify-center`) instead of both classes shipping and CSS
        // source-order deciding. Important utilities (pill's `!rounded-full`) are a
        // separate group, so variant intent is preserved.
        className={twMerge(
          'inline-flex items-center justify-center transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-interactive)] focus:outline-none',
          variantClasses[variant],
          (variantSizeOverrides[variant] as Record<string, string> | undefined)?.[size] ?? sizeClasses[size],
          (disabled || loading)
            ? 'bg-[var(--btn-disabled-bg)] text-[var(--btn-disabled-text)] opacity-[var(--opacity-disabled)] cursor-not-allowed'
            : ['bg-[var(--btn-bg)] text-[var(--btn-text)] hover:bg-[var(--btn-hover-bg)] hover:text-[var(--btn-hover-text)] cursor-pointer', variantHoverClasses[variant]],
          fillParent ? "after:absolute after:inset-0 after:content-['']" : '',
          className,
        )}
        {...props}
      >
        {loading ? (
          <span className="size-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
        ) : icon ? (
          <span className="shrink-0 flex items-center">{icon}</span>
        ) : null}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
