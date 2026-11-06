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
const LEGAL_FORMS = /(株式会社|有限会社|合同会社|合資会社|合名会社|一般社団法人|一般財団法人|公益社団法人|公益財団法人|社会福祉法人|医療法人|学校法人|㈱|㈲|㈳|\(株\)|\(有\)|\(合\)|\(社\)|\(財\))/g;
/**
 * 会社名・法人名の名寄せキー: 法人格（株式会社／(株)／㈱ など）・括弧・中黒・句読点・空白の違いと、全角半角・かな・大文字小文字の違いを吸収する。
 * 前株・後株（「株式会社A」と「A株式会社」）は同じキーになる。同じキーの候補が複数あるときは、先頭を選ばず「曖昧」として人に回すこと。
 */
export function normalizeCompanyName(s: string): string {
  return normalizeForSearch(s.normalize('NFKC').replace(LEGAL_FORMS, '').replace(/[()（）「」・,，.．、。'"]/g, ''));
}
/** フリガナ欄の検証（全角カタカナ・長音・空白のみ）。 */
export const isKatakana = (s: string) => /^[ァ-ヶー・　 ]+$/.test(s);
export const isHiragana = (s: string) => /^[ぁ-ゖー　 ]+$/.test(s);
