/** LLM や外部サービスへ送る前に個人情報をプレースホルダーへ置換し、応答中のプレースホルダーを元に戻す。メール・日本の電話番号・クレジットカード(Luhn検証)・マイナンバー(検査用数字検証)に対応。検出は完全ではないため、機密性の高い情報は送らない設計を優先すること。 */
export type PiiKind = 'EMAIL' | 'PHONE' | 'CARD' | 'MYNUMBER';

const luhn = (digits: string) => {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) (d *= 2), d > 9 && (d -= 9);
    sum += d;
  }
  return sum % 10 === 0;
};
/** マイナンバー(個人番号)12 桁の検査用数字。 */
export function isValidMyNumber(digits: string): boolean {
  if (!/^\d{12}$/.test(digits)) return false;
  let sum = 0;
  for (let n = 1; n <= 11; n++) sum += Number(digits[11 - n]) * (n <= 6 ? n + 1 : n - 5);
  const r = sum % 11;
  return Number(digits[11]) === (r <= 1 ? 0 : 11 - r);
}

const RULES: { kind: PiiKind; re: RegExp; ok?: (m: string) => boolean }[] = [
  // 先頭の否定後読みで、同じ文字列の途中から何度も照合し直す二乗時間の劣化（ReDoS）を防ぐ
  { kind: 'EMAIL', re: /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g },
  { kind: 'CARD', re: /(?<![\d-])(?:\d[ -]?){12,18}\d(?![\d-])/g, ok: (m) => { const d = m.replace(/\D/g, ''); return d.length >= 13 && d.length <= 19 && luhn(d); } },
  { kind: 'MYNUMBER', re: /(?<![\d-])\d{4}[ -]?\d{4}[ -]?\d{4}(?![\d-])/g, ok: (m) => isValidMyNumber(m.replace(/\D/g, '')) },
  { kind: 'PHONE', re: /(?<![\d-])(?:\+81[ -]?|0)\d{1,4}[ -]?\d{1,4}[ -]?\d{3,4}(?![\d-])/g, ok: (m) => { const d = m.replace(/\D/g, ''); return d.length >= 10 && d.length <= 13; } },
];

export type MaskResult = { text: string; entries: { placeholder: string; original: string; kind: PiiKind }[]; restore: (s: string) => string };
export function maskPii(
  input: string, kinds: readonly PiiKind[] = ['EMAIL', 'PHONE', 'CARD', 'MYNUMBER'],
  { namespace }: { namespace?: string } = {},
): MaskResult {
  const entries: MaskResult['entries'] = [];
  const seen = new Map<string, string>();
  const counters: Record<string, number> = {};
  let text = input.normalize('NFKC');
  if (namespace !== undefined && (!/^[A-Za-z0-9]{8,32}$/.test(namespace) || text.includes(`[${namespace}:`))) {
    throw new TypeError('Invalid or reserved mask namespace');
  }
  const prefix = namespace ? namespace + ':' : '';
  for (const rule of RULES) {
    if (!kinds.includes(rule.kind)) continue;
    text = text.replace(rule.re, (m) => {
      if (rule.ok && !rule.ok(m)) return m;
      const known = seen.get(`${rule.kind}:${m}`);
      if (known) return known;
      const placeholder = `[${prefix}${rule.kind}_${(counters[rule.kind] = (counters[rule.kind] ?? 0) + 1)}]`;
      seen.set(`${rule.kind}:${m}`, placeholder);
      entries.push({ placeholder, original: m, kind: rule.kind });
      return placeholder;
    });
  }
  const restore = (s: string) => entries.reduce((acc, e) => acc.split(e.placeholder).join(e.original), s);
  return { text, entries, restore };
}
