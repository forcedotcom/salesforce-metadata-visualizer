import {
  useState,
  useRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useId,
  createElement,
} from 'react';
import { createPortal } from 'react-dom';

interface TooltipPos {
  top: number;
  left: number;
  flipped: boolean;
}

const EDGE_PADDING = 8;
const SHOW_DELAY_MS = 200;
const HIDE_GRACE_MS = 150;

export function usePortalTooltip(text: string | null) {
  const [visible, setVisible] = useState(false);
  const [pos, setPos] = useState<TooltipPos | null>(null);
  const [nudge, setNudge] = useState(0);
  const triggerRef = useRef<HTMLElement | null>(null);
  const showTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const tooltipId = useId();

  const clearTimers = useCallback(() => {
    clearTimeout(showTimeoutRef.current);
    clearTimeout(hideTimeoutRef.current);
  }, []);

  const show = useCallback(() => {
    clearTimers();
    const el = triggerRef.current;
    if (!el || !text || !el.isConnected) return;
    const rect = el.getBoundingClientRect();
    const flipped = rect.top < 40;
    setPos({
      top: flipped ? rect.bottom + 6 : rect.top - 6,
      left: rect.left + rect.width / 2,
      flipped,
    });
    setNudge(0);
    showTimeoutRef.current = setTimeout(() => {
      if (triggerRef.current?.isConnected) setVisible(true);
    }, SHOW_DELAY_MS);
  }, [clearTimers, text]);

  const hideNow = useCallback(() => {
    clearTimers();
    setVisible(false);
    setPos(null);
    setNudge(0);
  }, [clearTimers]);

  const scheduleHide = useCallback(() => {
    // Pointer exit must not dismiss a tooltip whose trigger still owns keyboard
    // focus; blur or Escape owns dismissal in that interaction mode.
    if (triggerRef.current === document.activeElement) return;
    clearTimeout(showTimeoutRef.current);
    clearTimeout(hideTimeoutRef.current);
    hideTimeoutRef.current = setTimeout(hideNow, HIDE_GRACE_MS);
  }, [hideNow]);

  const keepOpen = useCallback(() => {
    clearTimeout(hideTimeoutRef.current);
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  // WCAG 2.2 SC 1.4.13: a visible tooltip can be dismissed without moving
  // pointer or focus. The trigger-level handler also cancels a pending show.
  useEffect(() => {
    if (!visible) return;
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') hideNow();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [visible, hideNow]);

  useLayoutEffect(() => {
    if (!visible || !pos) return;
    const el = document.getElementById(tooltipId) as HTMLDivElement | null;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    if (rect.left < EDGE_PADDING) {
      queueMicrotask(() => setNudge(EDGE_PADDING - rect.left));
    } else if (rect.right > vw - EDGE_PADDING) {
      queueMicrotask(() => setNudge(vw - EDGE_PADDING - rect.right));
    }
  }, [visible, pos, tooltipId]);

  const isShown = visible && pos && text;

  const setTriggerRef = (el: HTMLElement | null) => {
    triggerRef.current = el;
  };

  const triggerProps = {
    ref: setTriggerRef,
    onMouseEnter: show,
    onMouseLeave: scheduleHide,
    onFocus: show,
    onBlur: hideNow,
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.key === 'Escape') hideNow();
    },
    'aria-describedby': isShown ? tooltipId : undefined,
  };

  const tooltip = isShown
    ? createPortal(
        // eslint-disable-next-line react-hooks/refs -- createElement in a .ts hook trips this rule; tooltip reads are effect-only.
        createElement(
          'div',
          {
            id: tooltipId,
            role: 'tooltip',
            className: 'portal-tooltip',
            onMouseEnter: keepOpen,
            onMouseLeave: scheduleHide,
            style: {
              position: 'fixed',
              top: pos.top,
              left: pos.left + nudge,
              transform: pos.flipped ? 'translateX(-50%)' : 'translate(-50%, -100%)',
              width: 'max-content',
              maxWidth: 'min(400px, calc(100vw - 16px))',
              padding: '4px 8px',
              borderRadius: '6px',
              fontSize: '0.75rem',
              fontWeight: 500,
              lineHeight: 1.3,
              whiteSpace: 'pre-line' as const,
              overflowWrap: 'anywhere' as const,
              pointerEvents: 'auto' as const,
              background: 'var(--color-tooltip-bg)',
              color: 'var(--color-tooltip-text)',
              border: '1px solid var(--color-tooltip-border)',
              boxShadow: '0 2px 12px rgba(0,0,0,0.3), 0 0 0 0.5px rgba(255,255,255,0.06) inset',
              zIndex: 'var(--z-tooltip)',
            },
          },
          text
        ),
        document.body
      )
    : null;

  return { triggerProps, tooltip };
}
