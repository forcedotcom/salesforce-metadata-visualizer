import { getIconClass } from '../primitives/file-icon';

const X_PATHS = ['M18 6L6 18', 'M6 6l12 12'];

const SVG_PATHS: Record<string, string[]> = {
  file: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6'],
  folder: ['M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z'],
  plan: [
    'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z',
    'M14 2v6h6',
    'M16 13H8',
    'M16 17H8',
    'M10 9H8',
  ],
  database: [
    'M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7',
    'M20 7c0 2.21-3.582 4-8 4S4 9.21 4 7m16 0c0-2.21-3.582-4-8-4S4 4.79 4 7',
  ],
  symbol: ['M16 18l6-6-6-6', 'M8 6l-6 6 6 6'],
  problem: [
    'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z',
    'M12 9v4',
    'M12 17h.01',
  ],
  terminal: ['M4 17l6-5-6-5', 'M12 19h8'],
  git: [
    'M6 3v12',
    'M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    'M18 9a9 9 0 0 1-9 9',
  ],
  doc: ['M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z', 'M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z'],
};

const ICON_COLORS: Record<string, string> = {
  problem: 'var(--color-warning-text)',
  folder: 'var(--color-warning-text)',
  database: 'var(--color-interactive)',
  symbol: 'var(--color-info-text)',
  git: 'var(--color-danger-text)',
};

function createSvg(paths: string[], cssClass: string, color?: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.className.baseVal = cssClass;
  if (color) svg.style.color = color;
  for (const d of paths) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  return svg;
}

function buildXIcon(): SVGSVGElement {
  return createSvg(X_PATHS, 'mention-token-x');
}

export function buildMentionIconElement(type: string, label: string): HTMLSpanElement {
  const wrap = document.createElement('span');
  wrap.className = 'mention-token-icon-wrap';

  let iconEl: SVGSVGElement | HTMLSpanElement;

  if (type === 'file') {
    const iconClass = getIconClass(label);
    const span = document.createElement('span');
    span.className = `seti-icon seti-icon-${iconClass} mention-token-icon`;
    span.setAttribute('aria-hidden', 'true');
    iconEl = span;
  } else {
    const paths = SVG_PATHS[type] ?? SVG_PATHS.file;
    iconEl = createSvg(paths, 'mention-token-icon', ICON_COLORS[type]);
  }

  wrap.appendChild(iconEl);
  wrap.appendChild(buildXIcon());
  return wrap;
}
