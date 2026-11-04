function lightenHexColor(color: string, percent: number): string {
  const num = parseInt(color.slice(1), 16)
  const amt = Math.round(2.55 * percent)
  const R = (num >> 16) + amt
  const G = (num >> 8 & 0x00FF) + amt
  const B = (num & 0x0000FF) + amt
  const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v)
  return `#${(0x1000000 + (clamp(R)) * 0x10000 + (clamp(G)) * 0x100 + (clamp(B))).toString(16).slice(1).toUpperCase()}`
}

const FIXED_COLORS: ReadonlyArray<string> = ['#FF0000', '#FF6347', '#FFD700', '#FFFF00', '#9ACD32', '#008000', '#00CED1', '#20B2AA', '#0000FF', '#8A2BE2', '#800080', '#FF00FF']

export function getColorFromPalette(index: number): string {
  const baseIndex = Math.abs(index) % FIXED_COLORS.length
  const shiftPercent = Math.round(Math.abs(index) / FIXED_COLORS.length) * 10
  return lightenHexColor(FIXED_COLORS[baseIndex], shiftPercent)
}
