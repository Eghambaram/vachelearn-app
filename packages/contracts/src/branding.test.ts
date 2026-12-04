import {
  BRAND_MIN_CONTRAST,
  HexColor,
  brandTheme,
  contrastRatio,
  displayRatio,
  passesBrandContrast,
  suggestBrandColor,
} from './branding';

describe('brand colour contrast (D-146)', () => {
  it('computes WCAG ratios for known pairs', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    // The UI spec's token table rounds to nearest (3.36); the display rounds down, so a fail never reads as a pass.
    expect(contrastRatio('#1d9f73', '#ffffff')).toBeCloseTo(3.355, 3);
    expect(displayRatio(contrastRatio('#1d9f73', '#ffffff'))).toBe(3.35);
    expect(contrastRatio('#0f6e56', '#ffffff')).toBeGreaterThan(BRAND_MIN_CONTRAST);
  });

  it('the boundary: #767676 passes (4.54), #777777 fails (4.48)', () => {
    expect(passesBrandContrast('#767676')).toBe(true);
    expect(passesBrandContrast('#777777')).toBe(false);
    expect(displayRatio(contrastRatio('#777777', '#ffffff'))).toBe(4.47);
  });

  it('suggests the nearest darker shade that passes, and leaves a passing colour alone', () => {
    const suggested = suggestBrandColor('#1d9f73');
    expect(passesBrandContrast(suggested)).toBe(true);
    expect(relativeOrder(suggested, '#1d9f73')).toBe(true);
    expect(suggestBrandColor('#0f6e56')).toBe('#0f6e56');
    expect(passesBrandContrast(suggestBrandColor('#ffffff'))).toBe(true);
    expect(passesBrandContrast(suggestBrandColor('#ffff00'))).toBe(true);
  });

  it('normalises colours to lower-case #rrggbb and refuses anything else', () => {
    expect(HexColor.parse('#ABC')).toBe('#aabbcc');
    expect(HexColor.parse(' #0F6E56 ')).toBe('#0f6e56');
    for (const bad of ['0f6e56', '#0f6e5', 'red', '#ggg000', 'rgb(0,0,0)'])
      expect(HexColor.safeParse(bad).success).toBe(false);
  });
});

/** The suggestion is darker or equal channel by channel (same hue, scaled down). */
function relativeOrder(darker: string, original: string) {
  const ch = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  return ch(darker).every((v, i) => v <= ch(original)[i]!);
}

describe('brandTheme (D-151)', () => {
  it('is null without a valid #rrggbb colour, so nothing else can reach the CSS', () => {
    expect(brandTheme(null)).toBeNull();
    expect(brandTheme('')).toBeNull();
    expect(brandTheme('#fff')).toBeNull();
    expect(brandTheme('#0f6e56;}body{display:none')).toBeNull();
    expect(brandTheme('red')).toBeNull();
  });

  it('keeps a colour that already passes on every light surface', () => {
    expect(brandTheme('#0F6E56')?.primary).toBe('#0f6e56');
  });

  it('darkens only as needed: 4.5:1 with white and on the darkest light surface', () => {
    for (const color of ['#1d9f73', '#ed9e27', '#3b82f6', '#e11d48', '#767676']) {
      const theme = brandTheme(color)!;
      expect(contrastRatio(theme.primary, '#ffffff')).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.primary, '#f2f4f7')).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.primaryHover, '#ffffff')).toBeGreaterThan(
        contrastRatio(theme.primary, '#ffffff'),
      );
      expect(contrastRatio(theme.sidebar, '#ffffff')).toBeGreaterThanOrEqual(13);
    }
  });
});
