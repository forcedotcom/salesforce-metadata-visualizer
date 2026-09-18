import type { ComponentType, ReactNode } from 'react';
import { AlertCircle, AlertTriangle, Info, Check, X } from 'lucide-react';
import { useOpenExternalLink } from '../context/ExternalLinkContext';
export type InlineAlertVariant = 'danger' | 'warning' | 'info' | 'success' | 'neutral';
export type InlineAlertSize = 'xs' | 'sm' | 'md';
export type InlineAlertAlign = 'start' | 'end';

export type InlineAlertAction =
  | { label: string; href: string; onClick?: () => void }
  | { label: string; onClick: () => void; href?: undefined };

export interface InlineAlertProps {
  variant?: InlineAlertVariant;
  size?: InlineAlertSize;
  action?: InlineAlertAction;
  borderless?: boolean;
  children: ReactNode;
  className?: string;
  /**
   * Forwarded to the alert's root element. Lets a co-located control reference
   * the alert text for a programmatic association (e.g. `aria-describedby` on an
   * approval button pointing at the consequence this alert describes).
   */
  id?: string;
  icon?: ComponentType<{ className?: string }>;
  /**
   * When provided, renders a dismiss (×) control that fires this callback.
   * Opt-in: omit for a non-dismissable alert. The component only emits the
   * event — persisting "stays dismissed" is the consumer's concern.
   *
   * The × inherits the variant's text color (it's `currentColor`), so it always
   * matches the alert.
   *
   * a11y: when you hide the alert in response to this, move focus somewhere
   * sensible — the × unmounts while focused, so focus would otherwise fall to
   * <body>.
   */
  onDismiss?: () => void;
  /** Accessible label for the dismiss control. Default "Dismiss". */
  dismissLabel?: string;
  /**
   * Which edge the alert reads from. Default `'start'` — leading icon, text
   * aligned left.
   *
   * `'end'` right-aligns the copy and moves the icon inline, ahead of the first
   * word, so it travels with the text instead of anchoring the box's left edge.
   * Use it when the alert has to read as feedback on a right-aligned control
   * (e.g. `Notification`'s per-action error under its button): with the default
   * layout the icon holds the text block at full width, so wrapped lines stop
   * short of the control's edge and the alert reads as a separate message.
   *
   * Assumes a non-dismissable alert: `onDismiss` reserves right padding for the
   * ×, which insets the copy from the edge it is trying to line up with.
   *
   * Copy shape matters at this alignment. A break opportunity follows the inline
   * icon, so if the FIRST word is too long for the remaining line, the copy wraps
   * below the icon and leaves it alone on line one. Word-joiners don't suppress
   * it and `overflow-wrap` doesn't either (a word that fits on a line of its own
   * is moved rather than broken). Ordinary sentence openers are fine; avoid
   * leading with a long URL, path, or identifier.
   */
  align?: InlineAlertAlign;
  /**
   * Whether this alert owns a live region. Default `true` — danger/warning
   * announce assertively (`role="alert"`), info/success/neutral politely (`role="status"`).
   *
   * Pass `false` ONLY when the alert is composed inside another live region (e.g.
   * `Notification`'s per-action feedback). Nested live regions announce the same
   * text twice, so the enclosing region owns the announcement and this alert
   * renders as its icon + text treatment without a role of its own. Standalone
   * usage must keep the default so the message stays announced.
   */
  announce?: boolean;
}

const variantClasses: Record<InlineAlertVariant, string> = {
  danger: 'border-[var(--color-error)] text-[var(--color-error)]',
  warning: 'border-[var(--color-warning-text)] text-[var(--color-warning-text)]',
  info: 'border-[var(--color-info-text)] text-[var(--color-info-text)]',
  success: 'border-[var(--color-success-text)] text-[var(--color-success-text)]',
  // Non-semantic muted alert — a hint that reads as calm secondary text (e.g. an admin "setup required" notice), not a status color.
  neutral: 'border-[var(--color-border-default)] text-[var(--color-text-secondary)]',
};

const variantIcons: Record<InlineAlertVariant, typeof AlertCircle> = {
  danger: AlertCircle,
  warning: AlertTriangle,
  info: Info,
  success: Check,
  neutral: Info,
};

const sizeClasses: Record<InlineAlertSize, { container: string; containerBorderless: string; icon: string; inlineIcon: string }> = {
  // `inlineIcon` is the `align: 'end'` variant: no flex sizing (it sits in the
  // text flow), and a small negative baseline shift so it optically centers on
  // the first line's lowercase height.
  xs: { container: 'gap-1 px-1.5 py-1 text-xs', containerBorderless: 'gap-1 text-xs', icon: 'size-3 shrink-0 mt-0.5', inlineIcon: 'inline size-3 mr-1 align-[-0.125em]' },
  sm: { container: 'gap-1 px-2 py-1.5 text-xs', containerBorderless: 'gap-1 text-xs', icon: 'size-3 shrink-0 mt-0.5', inlineIcon: 'inline size-3 mr-1 align-[-0.125em]' },
  md: { container: 'gap-1.5 px-2.5 py-1.5 text-sm', containerBorderless: 'gap-1.5 text-sm', icon: 'size-3.5 shrink-0 mt-0.5', inlineIcon: 'inline size-3.5 mr-1 align-[-0.15em]' },
};

const actionClasses = "text-[length:inherit] font-normal underline hover:opacity-80 transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-interactive)] rounded-sm";

export function InlineAlert({ variant = 'danger', size = 'md', action, borderless, children, className, id, icon, onDismiss, dismissLabel = 'Dismiss', align = 'start', announce = true }: InlineAlertProps) {
  const Icon = icon ?? variantIcons[variant];
  // `announce: false` drops the role entirely (not a swap to a quieter one): the
  // enclosing live region is already announcing this text, and a nested region
  // would duplicate it. See the `announce` prop doc.
  const role = announce ? (variant === 'danger' || variant === 'warning' ? 'alert' : 'status') : undefined;
  const alignEnd = align === 'end';
  const sizes = sizeClasses[size];
  const openExternalLink = useOpenExternalLink();

  // Built outside the JSX so `href`/`onClick` narrow correctly inside the click handler.
  let actionEl: ReactNode = null;
  if (action) {
    if (action.href !== undefined) {
      const { href, onClick } = action;
      actionEl = (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            e.stopPropagation();
            // An explicit onClick takes precedence; otherwise delegate to the host
            // handler so the link works in webviews where target="_blank" is inert.
            // A modified click (cmd/ctrl/shift/alt or non-primary button) is left to the
            // browser so "open in new tab/window", "save link as", etc. keep working.
            // (`e.button === 0` is defensive — React only dispatches `click` for the
            // primary button; middle/right clicks fire auxclick/contextmenu instead.)
            if (onClick) {
              onClick();
            } else if (openExternalLink && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
              try {
                // Call the handler first; preventDefault() runs only if it didn't throw
                // synchronously, so a synchronous failure degrades to native navigation
                // instead of a dead link. This covers synchronous throws only — a
                // fire-and-forget handler (e.g. postMessage) that later fails to open the
                // URL has already suppressed native nav (there's no open confirmation).
                openExternalLink(href);
                e.preventDefault();
              } catch (err) {
                console.error('[InlineAlert] External link handler failed:', err);
              }
            }
          }}
          className={actionClasses}
        >
          {action.label}
          <span className="sr-only"> (opens externally)</span>
        </a>
      );
    } else {
      const { onClick } = action;
      actionEl = (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onClick(); }}
          className={actionClasses}
        >
          {action.label}
        </button>
      );
    }
  }

  return (
    <div
      id={id}
      role={role}
      className={[
        'flex items-start rounded-lg animate-fade-slide-in',
        // Right-aligned copy is what ties the alert to a right-aligned control:
        // every line ends on the same edge the control does.
        alignEnd && 'text-right',
        // `relative` anchors the absolute dismiss control; right padding is
        // widened when dismissable so wrapped copy never runs under the ×.
        onDismiss && 'relative',
        !borderless && 'border',
        borderless ? sizes.containerBorderless : sizes.container,
        onDismiss && (borderless ? 'pr-6' : 'pr-7'),
        variantClasses[variant],
        className,
      ].filter(Boolean).join(' ')}
    >
      {!alignEnd && <Icon className={sizes.icon} />}
      {/* `overflow-wrap` is load-bearing for `align="end"`, not cosmetic: the
          copy is width-capped to line up with a control, so an unbreakable token
          (a URL, a metadata path) would otherwise overflow the container —
          measured at 98-107px past the card edge in a 184px panel. It does NOT
          keep the inline icon company: a token that fits on a line of its own is
          moved there rather than broken, so a long FIRST word still wraps below
          the icon. See the `align` prop doc. */}
      <span className={['flex-1', alignEnd && '[overflow-wrap:anywhere]'].filter(Boolean).join(' ')}>
        {alignEnd && <Icon className={sizes.inlineIcon} />}
        {children}
        {actionEl && (
          <>
            {' '}
            {actionEl}
          </>
        )}
      </span>
      {onDismiss && (
        <button
          type="button"
          onClick={(e) => {
            // Don't let dismissal bubble to a clickable ancestor a consumer may
            // have wrapped the alert in.
            e.stopPropagation();
            onDismiss();
          }}
          aria-label={dismissLabel}
          // No text color: inherits the variant color (currentColor) so the ×
          // always matches the alert. Pinned to the top-right corner.
          className="absolute right-1.5 top-1.5 rounded p-0.5 transition-[opacity,transform] hover:opacity-70 motion-safe:active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-interactive)]"
        >
          <X size={13} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
