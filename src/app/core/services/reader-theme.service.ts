import { ReaderStyle } from '../models/common.model';

type CssRules = Record<string, Record<string, string>>;

/** Aplica siempre, sin importar el tema. Solo contiene desbordes puntuales (img, tablas, pre). */
export const BASE_THEME_RULES: CssRules = {
  'img, svg': {
    'max-width': '100% !important',
    'max-height': '100% !important',
    'object-fit': 'contain !important',
  },
  table: { 'max-width': '100% !important' },
  pre: {
    'white-space': 'pre-wrap !important',
    'word-wrap': 'break-word !important',
  },
};

/** Lee una variable CSS de :root (las define @theme y las sobrescribe cada paleta). */
function cssVar(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function colorRules(isDark: boolean): CssRules {
  const s = isDark ? '-dark' : '';
  const bg = cssVar(`--color-surface-white${s}`, isDark ? '#18181a' : '#f6efdf');
  const text = cssVar(`--color-main${s}`, isDark ? '#d8d8d4' : '#33291f');
  const link = cssVar(`--color-blue${s}`, isDark ? '#5fd3e8' : '#9a6a35');

  return {
    body: { background: `${bg} !important`, color: `${text} !important` },
    'a, a:link': { color: `${link} !important` },
  };
}

function rulesToCss(rules: CssRules): string {
  return Object.entries(rules)
    .map(([selector, props]) => {
      const body = Object.entries(props)
        .map(([prop, value]) => `${prop}: ${value};`)
        .join(' ');
      return `${selector} { ${body} }`;
    })
    .join('\n');
}

/** CSS completo que se inyecta en cada página del libro. */
export function buildThemeCss(style: ReaderStyle): string {
  let css = rulesToCss(colorRules(style.isDark));
  if (style.fontFamily) {
    css += `\nbody, body * { font-family: ${style.fontFamily} !important; }`;
  }
  if (style.lineHeight) {
    css += `\nbody, body * { line-height: ${style.lineHeight} !important; }`;
  }
  return css;
}