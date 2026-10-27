export interface NavItem {
  path: string;
  icon: string;
  label: string;
}

export interface ReaderFont {
  id: string;
  label: string;
  css: string | null;
}

export interface ReaderStyle {
  isDark: boolean;
  fontFamily: string | null;
  lineHeight: number | null;
}