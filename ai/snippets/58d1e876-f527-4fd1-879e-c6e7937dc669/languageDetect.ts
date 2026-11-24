/**
 * 言語の判定（日本語・中国語・韓国語・英語ほか）と、言語ごとの区間への分割
 *
 * 用途: 問い合わせを言語別の担当・プロンプトへ振り分ける、回答の言語が質問と合っているかを確かめる、翻訳が必要かを決める。
 * - 文字の種類（ひらがな・カタカナ・漢字・ハングル・ラテン文字・キリル文字・アラビア文字・タイ文字・デーヴァナーガリー）の割合で判定する
 * - 日本語と中国語は漢字を共有するので、かなが少しでもあれば日本語、かなが無く漢字が多ければ中国語（簡体 / 繁体の手がかりも返す）
 * - ラテン文字の言語は、よく出る短い単語（the / de / la / der / и など）の割合で英語・スペイン語・フランス語・ドイツ語・
 *   ポルトガル語・インドネシア語・ベトナム語を大まかに区別する（短い文では unknown を返す）
 * - URL・メールアドレス・コード・数字は数えない。確信度（0〜1）を一緒に返す
 */

export type Lang = 'ja' | 'zh' | 'ko' | 'en' | 'es' | 'fr' | 'de' | 'pt' | 'id' | 'vi' | 'ru' | 'ar' | 'th' | 'hi' | 'unknown';

const SCRIPTS: [string, RegExp][] = [
  ['hiragana', /[ぁ-ゟ]/],
  ['katakana', /[゠-ヿㇰ-ㇿｦ-ﾟ]/],
  ['han', /[㐀-䶿一-鿿豈-﫿]/],
  ['hangul', /[가-힯ᄀ-ᇿ㄰-㆏]/],
  ['latin', /[A-Za-zÀ-ɏḀ-ỿ]/],
  ['cyrillic', /[Ѐ-ӿ]/],
  ['arabic', /[؀-ۿ]/],
  ['thai', /[฀-๿]/],
  ['devanagari', /[ऀ-ॿ]/],
];

/** 判定に使わない部分（URL・メール・コード・数字）を除く */
export const stripNoise = (text: string) =>
  text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, ' ')
    .replace(/[0-9０-９]+/g, ' ');

export function scriptCounts(text: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const ch of stripNoise(text)) {
    for (const [name, re] of SCRIPTS) if (re.test(ch)) {
      counts[name] = (counts[name] ?? 0) + 1;
      break;
    }
  }
  return counts;
}

// 簡体字・繁体字に特有の字（よく出るものだけ）
const SIMPLIFIED = /[们这个来说时国会对没过还后发经长门问应现间进们东车书见关实业从产学开机认们]/;
const TRADITIONAL = /[們這個來說時國會對沒過還後發經長門問應現間進東車書見關實業從產學開機認]/;
// 日本語でしか使わない漢字（国字・新字体の一部）
const JA_KANJI = /[働込峠畑枠栃匂込辻凪鰯躾]/;

const STOPWORDS: Record<'en' | 'es' | 'fr' | 'de' | 'pt' | 'id' | 'vi', string[]> = {
  en: ['the', 'and', 'is', 'of', 'to', 'in', 'that', 'it', 'for', 'you', 'with', 'this', 'are', 'was', 'be', 'have', 'not', 'on', 'please', 'can'],
  es: ['el', 'la', 'de', 'que', 'y', 'en', 'los', 'del', 'las', 'por', 'un', 'una', 'para', 'con', 'es', 'no', 'se', 'al', 'lo', 'como'],
  fr: ['le', 'la', 'de', 'et', 'les', 'des', 'en', 'un', 'une', 'du', 'est', 'que', 'pour', 'pas', 'dans', 'je', 'vous', 'nous', 'avec', 'sur'],
  de: ['der', 'die', 'und', 'das', 'ist', 'nicht', 'ich', 'sie', 'es', 'mit', 'den', 'ein', 'eine', 'zu', 'auf', 'für', 'von', 'dem', 'wir', 'bitte'],
  pt: ['o', 'a', 'de', 'que', 'e', 'do', 'da', 'em', 'um', 'uma', 'para', 'com', 'não', 'os', 'as', 'no', 'na', 'por', 'mais', 'você'],
  id: ['yang', 'dan', 'di', 'ini', 'itu', 'dengan', 'untuk', 'tidak', 'dari', 'ke', 'saya', 'akan', 'ada', 'adalah', 'kami', 'anda', 'bisa', 'juga', 'atau', 'sudah'],
  vi: ['và', 'của', 'là', 'có', 'không', 'được', 'cho', 'này', 'những', 'một', 'các', 'với', 'tôi', 'bạn', 'trong', 'đã', 'để', 'người', 'khi', 'thì'],
};

export interface Detection {
  lang: Lang;
  confidence: number;
  /** 中国語のとき: 簡体字・繁体字の手がかり */
  variant?: 'simplified' | 'traditional';
  scripts: Record<string, number>;
}

export function detectLanguage(text: string, { minChars = 4 }: { minChars?: number } = {}): Detection {
  const scripts = scriptCounts(text);
  const total = Object.values(scripts).reduce((a, b) => a + b, 0);
  if (total < minChars) return { lang: 'unknown', confidence: 0, scripts };
  const get = (k: string) => scripts[k] ?? 0;
  const kana = get('hiragana') + get('katakana');
  const cjk = kana + get('han');
  const share = (n: number) => Math.round((n / total) * 100) / 100;
  if (get('hangul') / total > 0.3) return { lang: 'ko', confidence: share(get('hangul')), scripts };
  if (cjk / total > 0.3) {
    const cleaned = stripNoise(text);
    // かなが漢字に対して少しでもあれば日本語（中国語の文にかなは出ない）
    if (kana >= Math.max(1, get('han') * 0.05) || JA_KANJI.test(cleaned)) return { lang: 'ja', confidence: share(cjk), scripts };
    const s = (cleaned.match(new RegExp(SIMPLIFIED, 'g')) ?? []).length;
    const t = (cleaned.match(new RegExp(TRADITIONAL, 'g')) ?? []).length;
    return { lang: 'zh', confidence: share(get('han')), scripts, ...(s !== t ? { variant: s > t ? 'simplified' : 'traditional' } : {}) };
  }
  const single: [string, Lang][] = [['cyrillic', 'ru'], ['arabic', 'ar'], ['thai', 'th'], ['devanagari', 'hi']];
  for (const [script, lang] of single) if (get(script) / total > 0.5) return { lang, confidence: share(get(script)), scripts };
  if (get('latin') / total > 0.5) {
    const words = stripNoise(text).toLowerCase().match(/[a-zÀ-ɏḀ-ỿ]+/g) ?? [];
    if (/[ăâđêôơư]/i.test(text) && /[ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(text)) return { lang: 'vi', confidence: 0.9, scripts };
    const scores = (Object.keys(STOPWORDS) as (keyof typeof STOPWORDS)[]).map((l) => {
      const set = new Set(STOPWORDS[l]);
      return [l, words.filter((w) => set.has(w)).length] as const;
    }).sort((a, b) => b[1] - a[1]);
    const [best, n] = scores[0]!;
    const second = scores[1]![1];
    if (words.length < 3 || n === 0) return { lang: 'unknown', confidence: 0, scripts };
    // 文字の手がかり（ñ ¿ → es、ç œ → fr、ß ä ö ü → de、ã õ → pt）
    const hint: Lang | null = /[ñ¿¡]/i.test(text) ? 'es' : /[ßäöü]/i.test(text) ? 'de' : /[ãõ]/i.test(text) ? 'pt' : /[çœàèù]/i.test(text) ? 'fr' : null;
    const lang = hint && scores.find(([l]) => l === hint)![1] >= n - 1 ? hint : best;
    return { lang, confidence: Math.round(Math.min(1, (n - (lang === best ? second : n - 1) + 1) / Math.max(3, words.length / 3)) * 100) / 100, scripts };
  }
  return { lang: 'unknown', confidence: 0, scripts };
}

/** 文を区切って言語ごとの区間にする（日英混在の文書の翻訳対象を選ぶ等） */
export function splitByLanguage(text: string): { lang: Lang; text: string }[] {
  const sentences = text.split(/(?<=[。．！？!?\n])|(?<=\.)\s+/).filter((s) => s.trim());
  const out: { lang: Lang; text: string }[] = [];
  for (const s of sentences) {
    const d = detectLanguage(s, { minChars: 2 });
    const last = out[out.length - 1];
    if (last && (last.lang === d.lang || d.lang === 'unknown')) last.text += s;
    else out.push({ lang: d.lang, text: s });
  }
  return out;
}
