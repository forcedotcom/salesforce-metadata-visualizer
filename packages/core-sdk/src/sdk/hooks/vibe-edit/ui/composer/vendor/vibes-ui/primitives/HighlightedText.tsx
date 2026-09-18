import { highlightSegments } from '../chat/slashMatch';

/**
 * Renders `text` with the substrings matching `query` emphasized. The emphasis
 * is contrast-based (the command-palette convention): matched runs stay at full
 * brightness (`matchClassName`) while the surrounding runs are dimmed
 * (`baseClassName`) — no accent color, so it reads calm even at one character.
 *
 * When there is no match (empty query or query absent from the text), the text
 * renders plain and inherits its parent style — nothing is dimmed.
 */
export function HighlightedText({
  text,
  query,
  matchClassName,
  baseClassName = '',
}: {
  text: string;
  query: string;
  matchClassName: string;
  baseClassName?: string;
}) {
  const segments = highlightSegments(text, query);
  const hasMatch = segments.some((s) => s.match);
  if (!hasMatch) return <>{text}</>;
  return (
    <>
      {segments.map((seg, i) =>
        seg.match
          ? <span key={i} className={matchClassName}>{seg.text}</span>
          : <span key={i} className={baseClassName}>{seg.text}</span>,
      )}
    </>
  );
}

/** Dim the non-matched run; keep the matched run bright (primary). */
export const HIGHLIGHT_MATCH_CLASS = 'text-[var(--color-text-primary)]';
export const HIGHLIGHT_DIM_CLASS = 'text-[var(--color-text-secondary)]';
