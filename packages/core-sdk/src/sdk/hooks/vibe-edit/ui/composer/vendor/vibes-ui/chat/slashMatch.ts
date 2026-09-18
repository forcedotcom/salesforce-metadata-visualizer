import type { SlashCommand } from './slashCommands';

type SlashMatchField = 'name' | 'description' | null;

export interface SlashMatch {
  matched: boolean;
  /** Which field produced the match — 'name' is preferred over 'description'. */
  field: SlashMatchField;
}

/**
 * Case-insensitive contiguous-substring match across ALL parts of a command
 * (name + description), not just the name. An empty query matches everything as
 * a name match, so original ordering is preserved when nothing is typed.
 *
 * `field` lets callers rank name matches above description-only matches.
 */
export function matchSlashCommand(cmd: SlashCommand, query: string): SlashMatch {
  const q = query.trim().toLowerCase();
  if (!q) return { matched: true, field: 'name' };
  if (cmd.name.toLowerCase().includes(q)) return { matched: true, field: 'name' };
  if ((cmd.description ?? '').toLowerCase().includes(q))
    return { matched: true, field: 'description' };
  return { matched: false, field: null };
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

/**
 * Split `text` into consecutive segments flagged by whether they fall inside a
 * (case-insensitive) occurrence of `query`. Every non-overlapping occurrence is
 * flagged. An empty query (or no occurrence) yields a single non-match segment
 * spanning the whole string.
 */
export function highlightSegments(text: string, query: string): HighlightSegment[] {
  const q = query.trim();
  if (!q) return [{ text, match: false }];

  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const segments: HighlightSegment[] = [];
  let i = 0;

  while (i < text.length) {
    const idx = lowerText.indexOf(lowerQ, i);
    if (idx === -1) {
      segments.push({ text: text.slice(i), match: false });
      break;
    }
    if (idx > i) segments.push({ text: text.slice(i, idx), match: false });
    segments.push({ text: text.slice(idx, idx + q.length), match: true });
    i = idx + q.length;
  }

  return segments.length > 0 ? segments : [{ text, match: false }];
}
