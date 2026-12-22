function channels(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

const toHex = (rgb: number[]) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;

/** Mix a colour towards white; amount 0 = original, 1 = white. */
export function tint(hex: string, amount: number): string {
  return toHex(channels(hex).map((c) => c + (255 - c) * amount));
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [x, y] = [relativeLuminance(a), relativeLuminance(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** Darken a colour until it has at least `ratio` contrast against white (keeps text legible). */
export function readableOnWhite(hex: string, ratio = 4.5): string {
  let rgb = channels(hex);
  let out = hex;
  for (let i = 0; i < 30 && contrastRatio(out, '#ffffff') < ratio; i++) {
    rgb = rgb.map((c) => c * 0.9) as [number, number, number];
    out = toHex(rgb);
  }
  return out;
}

export const textOn = (background: string) => (contrastRatio(background, '#ffffff') >= 3 ? '#ffffff' : '#111827');
