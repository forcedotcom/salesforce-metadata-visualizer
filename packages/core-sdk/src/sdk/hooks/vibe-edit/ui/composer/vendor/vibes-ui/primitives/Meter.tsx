import { useEffect, useState, type CSSProperties } from 'react';
import { useReducedMotion } from './useReducedMotion';
import { scheduleFrame, cancelFrame } from './raf';

const METER_MIN = 0;
const METER_MAX = 100;
const DEFAULT_TRACK_CLASS = 'h-1.5 bg-[var(--color-border-subtle)]';

export interface MeterProps {
  /** Progress value; clamped to 0–100. */
  value: number;
  /** aria-label; when omitted the meter is decorative (aria-hidden) and the caller's adjacent text must carry the value. */
  label?: string;
  /** Richer screen-reader text, e.g. "1.2 MB used, almost full". */
  valueText?: string;
  /** Inline fill color (CSS color/token). Sets `background-color` directly, so it wins over any color utility in `fillClassName`. */
  fillColor?: string;
  /** Utility/marker classes for the fill — a color class, or a BEM hook paired with `fillColor` (which then owns the color). */
  fillClassName?: string;
  /** Track height/background override; defaults to a thin neutral track. */
  trackClassName?: string;
  /** Keep a visible sliver near 0 so a just-started value still reads. */
  minFill?: number;
  /** Pulse the fill so it reads as live/in-flight. */
  pulse?: boolean;
  /** Sweep the fill up from empty on mount so the value reads as a live gauge; aria still reports the true value throughout. */
  animateFromZero?: boolean;
  className?: string;
}

// A non-finite value (e.g. a caller's `used / 0` → NaN) floors to empty so aria-valuenow and the fill width never render "NaN".
const clamp = (n: number): number => (Number.isFinite(n) ? Math.min(Math.max(n, METER_MIN), METER_MAX) : METER_MIN);

/**
 * One determinate progress/gauge bar — track + width-driven fill — with shared
 * a11y and reduced-motion so the storage, deploy, context-usage, and plan-overview
 * meters can't drift. Labelled renders role="progressbar"; unlabelled is decorative
 * (aria-hidden) for surfaces whose adjacent text already announces the value.
 */
export function Meter({
  value,
  label,
  valueText,
  fillColor,
  fillClassName,
  trackClassName = DEFAULT_TRACK_CLASS,
  minFill = 0,
  pulse = false,
  animateFromZero = false,
  className,
}: MeterProps) {
  const reduced = useReducedMotion();
  const pct = clamp(value);
  // Width may sweep from empty on mount; aria always reports the true value so screen readers never hear the flourish.
  const [renderPct, setRenderPct] = useState(animateFromZero && !reduced ? METER_MIN : pct);
  useEffect(() => {
    if (!animateFromZero || reduced) {
      queueMicrotask(() => setRenderPct(pct));
      return;
    }
    const id = scheduleFrame(() => setRenderPct(pct));
    return () => cancelFrame(id);
  }, [pct, animateFromZero, reduced]);

  const labelled = label != null;
  const width = `${Math.max(renderPct, minFill)}%`;
  const fillStyle: CSSProperties = fillColor ? { width, backgroundColor: fillColor } : { width };
  return (
    <div
      role={labelled ? 'progressbar' : undefined}
      aria-hidden={labelled ? undefined : true}
      aria-label={labelled ? label : undefined}
      aria-valuemin={labelled ? METER_MIN : undefined}
      aria-valuemax={labelled ? METER_MAX : undefined}
      aria-valuenow={labelled ? Math.round(pct) : undefined}
      aria-valuetext={labelled ? valueText : undefined}
      className={['overflow-hidden rounded-full', trackClassName, className].filter(Boolean).join(' ')}
    >
      <div
        className={[
          'h-full rounded-full',
          fillClassName,
          pulse ? 'animate-pulse' : '',
          reduced ? '' : 'transition-[width,background-color] duration-[var(--duration-slow)] ease-[var(--ease)]',
        ]
          .filter(Boolean)
          .join(' ')}
        style={fillStyle}
      />
    </div>
  );
}
