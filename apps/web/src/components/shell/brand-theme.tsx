import type { BrandTheme } from '@vachelearn/contracts';

/**
 * The organisation's colour as the workspace theme (D-151). Emitted as a `:root` rule, not on the shell element,
 * so portalled dialogs, menus and the mobile navigation sheet use it too. Only the custom properties below are
 * written, and `brandTheme` has already re-checked each value as `#rrggbb` (D-147 note). A nonce-based CSP with a
 * `style-src` (before public deployment) must allow this element.
 */
export function BrandThemeStyle({ theme }: { theme: BrandTheme | null }) {
  if (!theme) return null;
  const css =
    `:root{--vl-color-primary:${theme.primary};--vl-color-primary-hover:${theme.primaryHover};` +
    `--vl-color-chart-1:${theme.primary};--vl-color-sidebar:${theme.sidebar};` +
    `--vl-color-sidebar-active:${theme.primary}}`;
  return <style data-testid="brand-theme">{css}</style>;
}
