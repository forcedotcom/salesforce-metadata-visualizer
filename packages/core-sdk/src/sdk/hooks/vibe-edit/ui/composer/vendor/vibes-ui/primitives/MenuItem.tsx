import { forwardRef } from 'react';
import { twMerge } from 'tailwind-merge';

export interface MenuItemProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: React.ReactNode;
  selected?: boolean;
  danger?: boolean;
}

export const MenuItem = forwardRef<HTMLButtonElement, MenuItemProps>(
  ({ icon, selected, danger, className, children, role = 'menuitem', ...props }, ref) => {
    return (
      <button
        ref={ref}
        role={role}
        // twMerge (matching Button) resolves Tailwind conflicts last-wins, so a
        // caller's className deterministically overrides the base — e.g. a
        // consumer passing `items-start` for multi-line rows beats the base
        // `items-center` regardless of stylesheet source order.
        className={twMerge(
          'flex items-center gap-2 w-full text-left px-3 py-1.5 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-interactive)] focus:outline-none',
          selected
            ? 'text-[var(--color-interactive)] font-medium'
            : danger
              ? 'text-[var(--color-danger-text)] hover:bg-[var(--color-surface-hover)]'
              : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]',
          className,
        )}
        {...props}
      >
        {icon && <span className="size-3.5 shrink-0 flex items-center justify-center">{icon}</span>}
        {children}
      </button>
    );
  }
);

MenuItem.displayName = 'MenuItem';
