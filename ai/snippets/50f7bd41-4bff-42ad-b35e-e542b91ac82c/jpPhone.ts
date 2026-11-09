/** 日本の電話番号の正規化・種別判定・整形。固定電話の市外局番は網羅しないため、整形は桁区切りが一意な種別と 03/06 のみ。 */
export type PhoneKind = 'mobile' | 'ip' | 'toll_free' | 'navi_dial' | 'landline' | 'unknown';
export type PhoneInfo = { digits: string; kind: PhoneKind; formatted: string | null };

export function normalizePhone(input: string): string {
  let s = input.normalize('NFKC').replace(/[\s\-‐‑‒–—―ー().]/g, '');
  if (s.startsWith('+81')) s = '0' + s.slice(3);
  return s;
}

export function parsePhone(input: string): PhoneInfo | null {
  const d = normalizePhone(input);
  if (!/^0\d{9,10}$/.test(d)) return null;
  const hy = (...n: number[]) => {
    let i = 0;
    return n.map((len) => d.slice(i, (i += len))).join('-');
  };
  // 0800 は着信課金(フリーダイヤル)で、080 の携帯番号より先に判定する
  if (/^0800\d{7}$/.test(d)) return { digits: d, kind: 'toll_free', formatted: hy(4, 3, 4) };
  if (/^0[789]0\d{8}$/.test(d)) return { digits: d, kind: 'mobile', formatted: hy(3, 4, 4) };
  if (/^050\d{8}$/.test(d)) return { digits: d, kind: 'ip', formatted: hy(3, 4, 4) };
  if (/^0120\d{6}$/.test(d)) return { digits: d, kind: 'toll_free', formatted: hy(4, 3, 3) };
  if (/^0570\d{6}$/.test(d)) return { digits: d, kind: 'navi_dial', formatted: hy(4, 3, 3) };
  if (/^0[36]\d{8}$/.test(d)) return { digits: d, kind: 'landline', formatted: hy(2, 4, 4) };
  if (d.length === 10 && /^0[1-9]/.test(d) && !/^0[789]0|^050|^0120|^0570/.test(d)) return { digits: d, kind: 'landline', formatted: null };
  return { digits: d, kind: 'unknown', formatted: null };
}
/** 入力欄の検証用。桁数だけ合う番号（090 で始まるのに桁数が足りない・11 桁の固定電話風など、kind が 'unknown'）は false。 */
export const isValidPhone = (input: string): boolean => { const p = parsePhone(input); return p !== null && p.kind !== 'unknown'; };
export const isMobilePhone = (input: string) => parsePhone(input)?.kind === 'mobile';
/** SMS 送信などで使う E.164 形式（+81...）。日本の番号でなければ null。 */
export function toE164(input: string): string | null {
  const p = parsePhone(input);
  return p && p.kind !== 'unknown' ? `+81${p.digits.slice(1)}` : null;
}
