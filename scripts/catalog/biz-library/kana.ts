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

const SMALL_KANA: Record<string, string> = { ァ: 'ア', ィ: 'イ', ゥ: 'ウ', ェ: 'エ', ォ: 'オ', ッ: 'ツ', ャ: 'ヤ', ュ: 'ユ', ョ: 'ヨ', ヮ: 'ワ', ヵ: 'カ', ヶ: 'ケ' };
/** 小書きのカナを大きいカナにそろえる（ャ→ヤ）。銀行の振込明細は小書き文字を使えない（ショウテン → ｼﾖｳﾃﾝ）ため、照合の前に両方へ適用する。 */
export const foldSmallKana = (s: string) => s.replace(/[ァィゥェォッャュョヮヵヶ]/g, (c) => SMALL_KANA[c]!);
// 振込人名義の法人格の略記: 先頭の「ｶ)」(株式会社)「ﾕ)」(有限会社)「ﾄﾞ)」(合同会社) など、末尾の「(ｶ」
const BANK_FORM = '(?:カ|ユ|ド|シャ|ザイ|イ|ガク|フク|ノウ|ソウ|ゴウ)';
const BANK_PREFIX = new RegExp(`^${BANK_FORM}[)]`);
const BANK_SUFFIX = new RegExp(`[(]${BANK_FORM}[)]?$`);
/**
 * 銀行の入金明細の振込人名義を、登録済みのフリガナと照合できる形にする: 半角カナ→全角、法人格の略記(ｶ) など)の除去、小書きカナの統一、
 * 空白・記号の除去。照合は「正規化した同士の完全一致」で行い、同じキーが複数あるときは自動で消し込まず人に回すこと。
 */
export function normalizePayerName(s: string): string {
  const t = halfKanaToFull(s).normalize('NFKC').replace(/\s+/g, '');
  return foldSmallKana(hiraganaToKatakana(t.replace(BANK_PREFIX, '').replace(BANK_SUFFIX, '').replace(/[()・,，.．、。'"\-ー]/g, ''))).toUpperCase();
}
