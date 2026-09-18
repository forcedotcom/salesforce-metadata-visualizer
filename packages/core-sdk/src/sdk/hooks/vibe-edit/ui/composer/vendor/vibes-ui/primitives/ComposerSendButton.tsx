import { ArrowUp } from 'lucide-react';
import { Button } from './Button';

export interface ComposerSendButtonProps {
  /**
   * Disabled when there is nothing ready to send (e.g., empty input or all
   * questions not yet answered). Renders with muted tokens via color-mix on
   * --color-text-tertiary so the visual treatment is identical everywhere.
   */
  disabled?: boolean;
  onClick?: () => void;
  /**
   * Accessible name for the button — also used as the tooltip text.
   * Defaults to "Send message" to match ChatComposer's idle label.
   * Pass "Send answers" in ClarifyFlowComposer, etc.
   */
  'aria-label'?: string;
  /**
   * True when the composer input is non-empty. Enables the
   * `hover:brightness-90` effect so the active primary-action button
   * visibly darkens on hover, matching ChatComposer's send affordance.
   */
  hasInput?: boolean;
}

/**
 * The standard composer send button, shared by ChatComposer and
 * ClarifyFlowComposer so the two cannot visually or behaviourally diverge.
 *
 * Active state:   --primary-action background, --primary-action-foreground text.
 * Disabled state: muted via `color-mix(in srgb, --color-text-tertiary 30%, transparent)`.
 *
 * A molecule, not an atom: it composes the Button atom, so it is titled
 * `Molecules/ComposerSendButton`.
 *
 * It intentionally does NOT handle the Stop (Square icon) morphing — that
 * belongs in the host composer that owns the running/stopped state.
 */
export function ComposerSendButton({
  disabled = false,
  onClick,
  'aria-label': ariaLabel = 'Send message',
  hasInput = false,
}: ComposerSendButtonProps) {
  return (
    <Button
      variant="icon"
      onClick={onClick}
      disabled={disabled}
      className={`composer-send-button size-9 rounded-lg${hasInput && !disabled ? ' hover:brightness-90' : ''}`}
      style={
        {
          '--btn-bg': 'var(--primary-action)',
          '--btn-text': 'var(--primary-action-foreground)',
          '--btn-hover-bg': 'var(--primary-action)',
          '--btn-hover-text': 'var(--primary-action-foreground)',
          '--btn-disabled-bg': 'color-mix(in srgb, var(--color-text-tertiary) 30%, transparent)',
          '--btn-disabled-text': 'var(--color-text-tertiary)',
        } as React.CSSProperties
      }
      aria-label={ariaLabel}
      data-tooltip={ariaLabel}
      data-tooltip-align="end"
    >
      <ArrowUp className="size-4" strokeWidth={2.5} aria-hidden />
    </Button>
  );
}
