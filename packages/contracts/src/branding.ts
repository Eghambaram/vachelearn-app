import { z } from 'zod';
import { IsoInstant } from './common';

/*
 * Tenant branding (Slice 3.8; D-146–D-149): a logo (an image asset with purpose `tenant_logo`) and a primary colour.
 * The colour must reach 4.5:1 against white (D-146): it is used as text on white and behind white button text. The
 * contrast functions below are the ones the API enforces, so the settings page previews exactly what will be accepted.
 */

/** `#rrggbb`, lower case (input is normalised: `#ABC` and `#AABBCC` are accepted and stored as `#aabbcc`). */
export const HexColor = z
  .string()
  .trim()
  .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'Use a colour like #0f6e56')
  .transform((v) => {
    const h = v.slice(1).toLowerCase();
    return `#${h.length === 3 ? [...h].map((c) => c + c).join('') : h}`;
  });

/** D-146: the minimum ratio against white (WCAG 2.x AA for normal text). */
export const BRAND_MIN_CONTRAST = 4.5;

const channel = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const rgb = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** WCAG 2.x relative luminance of a `#rrggbb` colour. */
export function relativeLuminance(hex: string) {
  const [r, g, b] = rgb(hex).map(channel) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio between two `#rrggbb` colours (1–21). */
export function contrastRatio(a: string, b: string) {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

/** Ratio shown to people: rounded down to 2 decimals, so "4.50" is never shown for 4.499. */
export const displayRatio = (ratio: number) => Math.floor(ratio * 100) / 100;

/** D-146: a `#rrggbb` colour's contrast against white, the one the guard measures. */
export const brandContrast = (hex: string) => contrastRatio(hex, '#ffffff');

export const passesBrandContrast = (hex: string) => brandContrast(hex) >= BRAND_MIN_CONTRAST;

/** An example colour for help text and the colour picker's start: VacheLearn's own primary (UI spec, tokens). */
export const BRAND_COLOR_EXAMPLE = '#0f6e56';

/**
 * D-146: the nearest darker shade of `hex` that passes against white — the same hue, each channel scaled down by the
 * smallest whole step that passes. A passing colour is returned unchanged.
 */
export function suggestBrandColor(hex: string) {
  if (passesBrandContrast(hex)) return hex;
  const [r, g, b] = rgb(hex);
  for (let step = 1; step <= 100; step++) {
    const f = 1 - step / 100;
    const out = `#${[r, g, b]
      .map((c) =>
        Math.round(c * f)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')}`;
    if (passesBrandContrast(out)) return out;
  }
  return '#000000';
}

/** `GET /tenant/branding` (`branding.read`): what every member's workspace needs, and the settings page. */
export const BrandingView = z.object({
  /** null: VacheLearn's own colour. Typed as strictly as the input: it is put into CSS later (D-147). */
  primaryColor: z
    .string()
    .regex(/^#[0-9a-f]{6}$/)
    .nullable(),
  /** The logo, when set; shown through `GET /tenant/branding/logo` (a signed redirect, D-148). */
  logo: z
    .object({
      assetId: z.uuid(),
      /** For `branding.update` holders only; null for everyone else (security review 3.8a). */
      fileName: z.string().nullable(),
      contentType: z.string(),
    })
    .nullable(),
  version: z.number().int().positive(),
  updatedAt: IsoInstant.nullable(),
});
export type BrandingView = z.infer<typeof BrandingView>;

/** `PATCH /tenant/branding` (`branding.update`): send only what changes, with the version read. */
export const UpdateBrandingBody = z.strictObject({
  version: z.number().int().positive(),
  primaryColor: HexColor.nullable().optional(),
  /** A `tenant_logo` asset of this tenant (from `POST /tenant/branding/logo`), or null to remove the logo. */
  logoAssetId: z.uuid().nullable().optional(),
});
export type UpdateBrandingBody = z.input<typeof UpdateBrandingBody>;
