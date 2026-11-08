import { wrapUntrusted, UNTRUSTED_NOTICE } from './promptTemplate';

/** RAG（検索拡張生成）のプロンプト構築と引用の検証。検索・生成は呼び出し側から注入するので、任意のベクトルDB/LLMに使える。 */
export type Source = { id: string; title?: string; text: string };

export function buildRagPrompt(question: string, sources: readonly Source[]): { system: string; user: string } {
  const docs = sources.map((s, i) => wrapUntrusted('source', s.text, { n: String(i + 1), ...(s.title ? { title: s.title } : {}) })).join('\n');
  return {
    system: ['あなたは提供された資料だけに基づいて回答するアシスタントです。', '- 回答の根拠にした資料の番号を [1] のように文末に付けてください。', '- 資料に答えが無い場合は、推測せず「資料からは分かりません」と答えてください。', `- ${UNTRUSTED_NOTICE.replace('<document> や <user_input>', '<source>')}`].join('\n'),
    user: `${docs}\n\n<question>\n${question.replace(/<\/?question>/gi, '')}\n</question>`,
  };
}

/** 回答中の [n] / [n, m] 引用を抽出し、実在する資料番号だけを返す（存在しない番号は invalid）。 */
export function extractCitations(answer: string, sourceCount: number): { cited: number[]; invalid: number[] } {
  const cited = new Set<number>(), invalid = new Set<number>();
  for (const m of answer.matchAll(/\[(\d+(?:\s*[,、]\s*\d+)*)\]/g)) {
    for (const n of m[1]!.split(/\s*[,、]\s*/).map(Number)) (n >= 1 && n <= sourceCount ? cited : invalid).add(n);
  }
  return { cited: [...cited].sort((a, b) => a - b), invalid: [...invalid].sort((a, b) => a - b) };
}

/** refused: 資料が無い、またはモデルが「分かりません」と答えた（根拠が無いと正直に答えた状態）。grounded:false の「引用が付かない・不正な回答」とは区別して扱う。 */
export type RagResult = { answer: string; sources: Source[]; cited: Source[]; grounded: boolean; refused: boolean };
/** retrieve で資料を取得 → generate で回答 → 引用を検証。引用が無い/不正な回答は grounded:false にして、UI で注意表示や再生成ができる。 */
export async function answerWithSources(question: string, deps: { retrieve: (q: string) => Promise<Source[]>; generate: (p: { system: string; user: string }) => Promise<string> }, o: { maxSources?: number } = {}): Promise<RagResult> {
  const sources = (await deps.retrieve(question)).slice(0, o.maxSources ?? 5);
  if (sources.length === 0) return { answer: '資料からは分かりません。', sources: [], cited: [], grounded: false, refused: true };
  const answer = await deps.generate(buildRagPrompt(question, sources));
  const { cited, invalid } = extractCitations(answer, sources.length);
  const refused = /資料からは分かりません/.test(answer);
  return { answer, sources, cited: cited.map((n) => sources[n - 1]!), grounded: refused || (cited.length > 0 && invalid.length === 0), refused };
}
