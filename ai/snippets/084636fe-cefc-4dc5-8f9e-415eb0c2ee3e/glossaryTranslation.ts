/**
 * 翻訳の用語集（訳語の固定）。外部ライブラリ不要。機械翻訳・LLM 翻訳の前後で、決まった訳語が守られるようにする。
 * - protectTerms: 翻訳前に、原文中の用語（長い語を優先）を目印に置き換える。翻訳後に restore で決まった訳語に戻す（目印が消えた用語は missing で返す）
 * - checkGlossary: 翻訳後に、原文にある用語の訳語が訳文にあるか・使ってはいけない訳（禁止訳）が混じっていないかを検査する
 */
export class GlossaryError extends Error {}
const fail = (m: string): never => { throw new GlossaryError(m); };

export type GlossaryTerm = { source: string; target: string; /** 使ってはいけない訳（ゆれ・誤訳の既知のパターン）。 */ forbidden?: readonly string[]; caseSensitive?: boolean };

function checkGlossaryTerms(glossary: readonly GlossaryTerm[]) {
  const seen = new Set<string>();
  for (const t of glossary) {
    if (!t.source || !t.target) fail('用語の原語と訳語は空にできません');
    const key = t.caseSensitive ? t.source : t.source.toLowerCase();
    if (seen.has(key)) fail(`原語が重複しています: ${t.source}`);
    seen.add(key);
  }
}
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const regexFor = (t: GlossaryTerm) => new RegExp(escapeRe(t.source), t.caseSensitive ? 'g' : 'gi');
const mark = (i: number) => `⟦${i}⟧`;

export function protectTerms(text: string, glossary: readonly GlossaryTerm[]): { text: string; restore: (translated: string) => { text: string; missing: string[] } } {
  checkGlossaryTerms(glossary);
  if (/⟦\d+⟧/.test(text)) fail('原文に目印の文字（⟦ ⟧）が含まれています');
  const ordered = glossary.map((t, i) => ({ t, i })).sort((a, b) => b.t.source.length - a.t.source.length);
  let out = text;
  const used = new Set<number>();
  for (const { t, i } of ordered) {
    out = out.replace(regexFor(t), () => { used.add(i); return mark(i); });
  }
  return {
    text: out,
    restore(translated: string) {
      let result = translated;
      const missing: string[] = [];
      for (const i of used) {
        const m = mark(i);
        if (!result.includes(m)) { missing.push(glossary[i]!.source); continue; }
        result = result.split(m).join(glossary[i]!.target);
      }
      return { text: result, missing };
    },
  };
}

export type GlossaryViolation = { source: string; kind: 'missing-target' | 'forbidden'; detail: string };

export function checkGlossary(source: string, translation: string, glossary: readonly GlossaryTerm[]): GlossaryViolation[] {
  checkGlossaryTerms(glossary);
  const out: GlossaryViolation[] = [];
  for (const t of glossary) {
    const present = regexFor(t).test(source);
    if (present && !translation.includes(t.target)) out.push({ source: t.source, kind: 'missing-target', detail: t.target });
    for (const bad of t.forbidden ?? []) if (bad && translation.includes(bad)) out.push({ source: t.source, kind: 'forbidden', detail: bad });
  }
  return out;
}
