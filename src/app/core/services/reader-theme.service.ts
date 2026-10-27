import { ReaderStyle } from "../models/common.model";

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

const LIGHT_RULES: CssRules = {
  body: { background: '#f6efdf !important', color: '#33291f !important' },
  'a, a:link': { color: '#9a6a35 !important' },
};

const DARK_RULES: CssRules = {
  body: { background: '#18181a !important', color: '#d8d8d4 !important' },
  'a, a:link': { color: '#5fd3e8 !important' },
};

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
  let css = rulesToCss(style.isDark ? DARK_RULES : LIGHT_RULES);
  if (style.fontFamily) {
    css += `\nbody, body * { font-family: ${style.fontFamily} !important; }`;
  }
  if (style.lineHeight) {
    css += `\nbody, body * { line-height: ${style.lineHeight} !important; }`;
  }
  return css;
}