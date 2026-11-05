/** 全角/半角・ひらがな/カタカナ変換と検索用の正規化。 */
export const toHalfWidthAscii = (s: string) => s.replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/　/g, ' ');
export const toFullWidthAscii = (s: string) => s.replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0)).replace(/ /g, '　');

export const hiraganaToKatakana = (s: string) => s.replace(/[ぁ-ゖゝゞ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
export const katakanaToHiragana = (s: string) => s.replace(/[ァ-ヶヽヾ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

const HALF = 'ｦｧｨｩｪｫｬｭｮｯｰｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ';
const FULL = 'ヲァィゥェォャュョッーアイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン';
const VOICED = 'カキクケコサシスセソタチツテトハヒフヘホ';
const SEMI = 'ハヒフヘホ';
/** 半角カナ（濁点・半濁点つき）を全角カナへ。 */
export function halfKanaToFull(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const idx = HALF.indexOf(s[i]!);
    if (idx < 0) {
      out += s[i];
      continue;
    }
    let ch = FULL[idx]!;
    const next = s[i + 1];
    if (next === 'ﾞ' && VOICED.includes(ch)) (ch = String.fromCharCode(ch.charCodeAt(0) + 1)), i++;
    else if (next === 'ﾞ' && ch === 'ウ') (ch = 'ヴ'), i++;
    else if (next === 'ﾟ' && SEMI.includes(ch)) (ch = String.fromCharCode(ch.charCodeAt(0) + 2)), i++;
    out += ch;
  }
  return out;
}

/** 名寄せ・検索向け: 半角カナ→全角、全角英数→半角、ひらがな→カタカナ、小文字化、空白除去。 */
export function normalizeForSearch(s: string): string {
  return hiraganaToKatakana(toHalfWidthAscii(halfKanaToFull(s))).toLowerCase().replace(/\s+/g, '');
}
/** フリガナ欄の検証（全角カタカナ・長音・空白のみ）。 */
export const isKatakana = (s: string) => /^[ァ-ヶー・　 ]+$/.test(s);
export const isHiragana = (s: string) => /^[ぁ-ゖー　 ]+$/.test(s);
