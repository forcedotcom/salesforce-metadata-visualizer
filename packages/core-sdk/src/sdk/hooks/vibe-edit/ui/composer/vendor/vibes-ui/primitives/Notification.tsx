import { useId, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button, type ButtonVariant } from './Button';
import { InlineAlert } from './InlineAlert';

export interface NotificationAction {
  label: string;
  onClick: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  /**
   * Failure feedback for THIS action's last attempt, rendered directly beneath
   * its button so the message reads as "that button didn't work" instead of
   * replacing the notification's own title/description (which still explain the
   * underlying problem and the recovery path).
   *
   * Presentational and consumer-owned: the notification never infers this from a
   * click. Set it when the action fails, clear it when the consumer retries or
   * the action succeeds.
   *
   * Clear it on retry rather than leaving the previous message up. A second
   * failure with byte-identical copy mutates nothing, so neither the entrance
   * animation nor the live region fires and the retry looks like it did nothing.
   * Clearing (or varying the copy per attempt) makes each failure land.
   */
  errorMessage?: string;
}

export interface NotificationLink {
  label: string;
  onClick: () => void;
}

export type NotificationSize = 'default' | 'compact';
export type NotificationDismissTone = 'default' | 'quiet';

export interface NotificationProps {
  icon?: ReactNode;
  title: string;
  /** Optional id for associating the title text with another control via aria-describedby. */
  titleId?: string;
  description?: ReactNode;
  actions?: NotificationAction[];
  link?: NotificationLink;
  onDismiss?: () => void;
  /** Semantic dismiss treatment. `quiet` stays neutral and brightens without adding a hover surface. */
  dismissTone?: NotificationDismissTone;
  role?: 'alert' | 'status';
  className?: string;
  /**
   * Visual density. `default` preserves the notification card treatment.
   * `compact` uses an inline, spacing-scale-based treatment while preserving
   * content, interaction order, live-region semantics, and a 32px dismiss target.
   * @default 'default'
   */
  size?: NotificationSize;
  /**
   * Whether the notification uses its entrance animation when mounted. Disable
   * for persistent in-page notices whose remount must not imply a new event.
   * @default true
   */
  animateOnMount?: boolean;
}

export function Notification({
  icon,
  title,
  titleId,
  description,
  actions,
  link,
  onDismiss,
  dismissTone = 'default',
  role,
  className,
  size = 'default',
  animateOnMount = true,
}: NotificationProps) {
  const compact = size === 'compact';
  // One base per instance; per-action error ids derive from it so a duplicated
  // action label can't collide two `aria-describedby` targets.
  const idBase = useId();
  return (
    <div
      role={role ?? (onDismiss ? 'status' : 'alert')}
      className={[
        compact
          ? 'w-full rounded-md border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] px-2 py-1 shadow-none'
          : 'w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] p-4 shadow-[var(--shadow-xl)]',
        animateOnMount && 'animate-notification-drop',
        className,
      ].filter(Boolean).join(' ')}
    >
      <div className={compact ? 'flex items-center gap-2' : 'flex items-start gap-3'}>
        {icon && <span className={compact ? 'shrink-0' : 'shrink-0 mt-0.5'}>{icon}</span>}
        <div className={compact ? 'flex-1 min-w-0 [overflow-wrap:anywhere]' : 'flex-1 min-w-0'}>
          <p id={titleId} className="text-sm text-[var(--color-text-primary)]">
            {title}
            {link && (
              <>
                {' '}
                <button
                  type="button"
                  onClick={link.onClick}
                  className="inline text-[var(--color-interactive-text)] hover:underline cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-interactive)] bg-transparent border-0 p-0 text-sm font-inherit"
                >
                  {link.label}
                </button>
              </>
            )}
          </p>
          {description && (
            <p className={`text-sm text-[var(--color-text-tertiary)] ${compact ? 'mt-1' : 'mt-2'}`}>
              {description}
            </p>
          )}
        </div>
        {onDismiss && (
          <Button
            variant="icon"
            size="xs"
            aria-label="Dismiss notification"
            onClick={onDismiss}
            className={[
              'transition-transform motion-safe:active:scale-90',
              compact && 'size-8',
              dismissTone === 'quiet' && '!text-[var(--color-text-tertiary)] hover:!bg-transparent hover:!text-[var(--color-text-primary)] hover:brightness-125',
            ].filter(Boolean).join(' ')}
          >
            <X className="size-3.5" />
          </Button>
        )}
      </div>
      {actions && actions.length > 0 && (
        // `flex-wrap` + `items-start` keep multiple actions (and their feedback)
        // from overflowing a narrow notification; an erroring action gets a column
        // so its message sits under its own button.
        <div className={compact
          ? 'flex flex-wrap items-start justify-end gap-2 mt-2'
          : 'flex flex-wrap items-start justify-end gap-2 mt-4'}>
          {actions.map((action, i) => {
            const key = `${action.label}-${i}`;
            const errorId = action.errorMessage ? `${idBase}-action-error-${i}` : undefined;
            return (
              // The keyed wrapper MUST exist in both states. Switching the list
              // child from Button → div when an error appears (and back when it
              // clears) makes React unmount/recreate the button, dropping keyboard
              // focus to <body> in the primary retry flow.
              <div
                key={key}
                className={[
                  'flex flex-col items-end',
                  // Only an erroring action grows: its message spans the leftover
                  // footer width instead of being squeezed to the button's own
                  // width. The floor makes the footer wrap rather than shredding
                  // the message into a one-word column in a narrow panel; `min()`
                  // keeps that floor from ever exceeding the row.
                  action.errorMessage && `flex-1 ${compact ? 'gap-1' : 'gap-2'} min-w-[min(12rem,100%)]`,
                ].filter(Boolean).join(' ')}
              >
                <Button
                  variant={action.variant ?? (i === actions.length - 1 ? 'primary' : 'secondary')}
                  size="sm"
                  loading={action.loading}
                  onClick={action.onClick}
                  // Reachable on focus — except while `loading`, which disables the
                  // button and drops it out of most AT focus order. The enclosing
                  // live region still announces the error, so nothing is lost.
                  aria-describedby={errorId}
                >
                  {action.label}
                </Button>
                {action.errorMessage && (
                  /*
                    `align="end"` right-aligns the copy and inlines the icon, so
                    every line ends on the button's edge — left-aligned wrapped copy
                    stops 20-30px short and reads as a second card-level message.

                    `announce={false}`: this notification's root is already a live
                    region, so the enclosing region announces the inserted error —
                    a nested `role="alert"` would read it twice. The button's
                    `aria-describedby` keeps it reachable on focus.

                    The width cap keeps the message out of the card's left margin:
                    shrink-to-fit for a one-liner, 72% in a normal panel, and a
                    `12rem` floor (bounded by `100%`) so a narrow panel widens the
                    message instead of shredding it into a one-word ribbon.
                  */
                  <InlineAlert
                    id={errorId}
                    variant="danger"
                    size="sm"
                    borderless
                    align="end"
                    announce={false}
                    className="max-w-[min(100%,max(72%,12rem))]"
                  >
                    {action.errorMessage}
                  </InlineAlert>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
