import type { Snippet } from "./snippet";

const normalize = (text: string) => text.normalize("NFKC").toLowerCase();
const japanese = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const singleKanji = /^\p{Script=Han}$/u;
const segmenter =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("ja", { granularity: "word" })
    : undefined;
const requestWords = new Set([
  "した",
  "する",
  "しない",
  "できる",
  "でき",
  "たい",
  "ほしい",
  "ください",
  "お願い",
  "ため",
]);

function segmentTerms(terms: string[]) {
  if (!segmenter) return terms;
  return [
    ...new Set(
      terms.flatMap((term) => {
        if (!japanese.test(term)) return [term];
        const parts = [...segmenter.segment(term)];
        const words: string[] = [];
        for (let i = 0; i < parts.length; i++) {
          if (!parts[i].isWordLike) continue;
          const prefix = parts[i].segment;
          const next = parts[i + 1];
          // ICU may split technical prefixes and short compounds such as 非root, 再試行 and 和暦.
          const joinNext =
            next?.isWordLike &&
            (["再", "非", "未", "無"].includes(prefix) ||
              (singleKanji.test(prefix) && singleKanji.test(next.segment)));
          const word = joinNext ? prefix + parts[++i].segment : prefix;
          if (word.length >= 2 && !requestWords.has(word)) words.push(word);
        }
        return words;
      }),
    ),
  ];
}

/**
 * 3 文字以下の英数字（er・qr・cli・s3 など）は、単語として現れる場合だけ一致とみなす。
 * 部分文字列で探すと、"er" が useForm の説明に、"cli" が client に一致してしまうため。
 */
function matcher(term: string): (text: string) => boolean {
  if (!/^[a-z0-9]{1,3}$/.test(term)) return (text) => text.includes(term);
  const word = new RegExp(`(?<![a-z0-9])${term}(?![a-z0-9])`);
  return (text) => word.test(text);
}

export type MatchConfidence = "high" | "medium" | "low";
/**
 * 一致の確からしさ。high: 全語が一致し、その 6 割以上が名前・別名・タグに当たっている。
 * medium: 全語が説明文で一致、または分割した語の大半が一致して名前・タグにも当たっている。
 * low: 一部の語だけ・コード中の文字列だけの一致、または英数字の語（製品名・技術名）が一致しない（専用の部品がない可能性が高い）。
 */
function confidenceOf(
  mode: string,
  exact: boolean,
  scores: number[],
  tokens: string[],
): MatchConfidence {
  if (mode === "filter" || exact) return "high";
  const best = Math.max(0, ...scores);
  const coverage = scores.filter((s) => s > 0).length / scores.length;
  const described = scores.filter((s) => s >= 2).length / scores.length;
  // 語の 6 割以上が名前・別名・タグに当たっていれば high（1 語だけ説明文に出てくる部品を high にしない）
  const named = scores.filter((s) => s >= 5).length;
  if (mode === "all")
    return named >= Math.ceil(scores.length * 0.6)
      ? "high"
      : best >= 2
        ? "medium"
        : "low";
  // 英数字の語（Chrome・Terraform などの製品名・技術名）が一致していなければ、他の一般的な語（機能・拡張など）が
  // 当たっていても low にする。依頼の中心になる語が抜けた部品を薦めないため
  const missesName = tokens.some(
    (token, index) =>
      scores[index] === 0 && /^[a-z0-9][a-z0-9.+#-]*$/.test(token),
  );
  if (missesName) return "low";
  if (
    mode === "segmented" &&
    coverage >= 2 / 3 &&
    described >= 0.5 &&
    best >= 5
  )
    return "medium";
  return "low";
}

function rankCore(
  snippets: Snippet[],
  query: string,
  prior: (snippet: Snippet) => number = () => 0,
) {
  const phrase = normalize(query).trim().replace(/\s+/g, " ");
  const terms = [...new Set(phrase.split(" ").filter(Boolean))];
  const documents = snippets.map((snippet) => {
    // 同梱している依存ファイル（2 つ目以降の実装）の公開名は、その部品の名前としては扱わない。
    // 例: LINE Bot が同梱する webhookSignature の verifySlackSignature で、"slack" が名前に一致してしまうため。
    const mainFile = snippet.files.find(
      (file) => file.role === "implementation",
    )?.name;
    const own = (symbol: { file?: string }) =>
      !symbol.file || !mainFile || symbol.file === mainFile;
    const names = [
      snippet.title,
      ...snippet.reuse.aliases,
      ...snippet.reuse.exports.filter(own).map((symbol) => symbol.name),
    ].map(normalize);
    const primary = names.concat(snippet.tags.map(normalize)).join(" ");
    const secondary = normalize(
      [
        snippet.reuse.purpose,
        ...snippet.reuse.useCases,
        snippet.description,
        ...(snippet.reuse.limitations ?? []),
        ...snippet.reuse.exports
          .filter((symbol) => !own(symbol))
          .map((symbol) => symbol.name),
      ].join(" "),
    );
    let code: string | undefined;
    return {
      snippet,
      exact: names.includes(phrase),
      score(term: string) {
        const has = matcher(term);
        if (names.includes(term)) return 8;
        if (has(primary)) return 5;
        if (has(secondary)) return 2;
        code ??= normalize(
          snippet.files
            .filter((file) => file.role === "implementation")
            .map((file) => file.code)
            .join("\n"),
        );
        return has(code) ? 1 : 0;
      },
    };
  });

  const score = (tokens: string[]) =>
    documents.map(({ snippet, exact, score }) => {
      const scores = tokens.map(score);
      const reasons = tokens.filter((_, index) => scores[index] > 0);
      return {
        snippet,
        exact,
        scores,
        reasons,
        hits: reasons.length,
        matched: reasons.length === tokens.length,
      };
    });
  const original = score(terms);
  const all = original.filter((entry) => entry.matched);
  const segmented = all.length ? [] : segmentTerms(terms);
  const segmentedMatches =
    segmented.length && segmented.join(" ") !== terms.join(" ")
      ? score(segmented).filter((entry) => entry.hits > 0)
      : [];
  const useSegments = segmentedMatches.length > 0;
  const mode = !terms.length
    ? "filter"
    : all.length
      ? "all"
      : useSegments
        ? "segmented"
        : "partial";
  const tokens = useSegments ? segmented : terms;
  const pool = all.length
    ? all
    : useSegments
      ? segmentedMatches
      : original.filter((entry) => entry.hits > 0);
  const weights = tokens.map((_, index) => {
    if (!useSegments) return 1;
    const frequency = pool.filter((entry) => entry.scores[index] >= 2).length;
    return 1 + Math.log((pool.length + 1) / (frequency + 1));
  });
  // prior は比較のたびに呼ぶと重い（検証状態の計算でコード全体のハッシュを取る）ので、部品ごとに 1 回だけ計算する
  const priors = new Map<Snippet, number>();
  const priorOf = (snippet: Snippet) => {
    let value = priors.get(snippet);
    if (value === undefined) priors.set(snippet, (value = prior(snippet)));
    return value;
  };
  return pool
    .map(({ exact, scores, ...entry }) => ({
      ...entry,
      exact,
      mode,
      confidence: confidenceOf(mode, exact, scores, tokens),
      totalTerms: tokens.length,
      score: scores.reduce<number>(
        (sum, value, index) => sum + value * (value >= 2 ? weights[index] : 1),
        0,
      ),
    }))
    .sort(
      (a, b) =>
        Number(b.exact) - Number(a.exact) ||
        (useSegments ? b.score - a.score : b.hits - a.hits) ||
        b.score - a.score ||
        b.hits - a.hits ||
        priorOf(b.snippet) - priorOf(a.snippet) ||
        a.snippet.title.localeCompare(b.snippet.title, "ja") ||
        a.snippet.id.localeCompare(b.snippet.id),
    );
}

const CAMEL = /^[a-z][a-z0-9]*(?:[A-Z][a-z0-9]*)+$/;
const GLUE = new Set([
  "use",
  "get",
  "set",
  "is",
  "to",
  "on",
  "with",
  "for",
  "the",
  "of",
]);
/** useCopyToClipboard → "copy clipboard"（識別子そのままでは当たらないとき、単語に分けて探し直す用） */
export function splitIdentifiers(query: string): string | null {
  let changed = false;
  const out = query
    .split(/\s+/)
    .map((token) => {
      if (!CAMEL.test(token)) return token;
      changed = true;
      const words = token
        .replace(/([A-Z])/g, " $1")
        .toLowerCase()
        .split(" ");
      const meaningful = words.filter((w) => !GLUE.has(w));
      return (meaningful.length ? meaningful : words).join(" ");
    })
    .join(" ");
  return changed ? out : null;
}
const rankOf = (r: { confidence: MatchConfidence }[]) =>
  r.length === 0 ? -1 : { low: 0, medium: 1, high: 2 }[r[0]!.confidence];

/**
 * Deterministic Japanese/English keyword search shared by UI, HTTP and MCP.
 * camelCase の識別子（useCopyToClipboard など）で確からしい一致が無いときは、単語に分けた検索の結果が良ければそちらを返す。
 */
export function rankSnippets(
  snippets: Snippet[],
  query: string,
  prior: (snippet: Snippet) => number = () => 0,
) {
  const first = rankCore(snippets, query, prior);
  if (rankOf(first) >= 1) return first;
  const split = splitIdentifiers(query);
  if (!split) return first;
  const second = rankCore(snippets, split, prior);
  return rankOf(second) > rankOf(first) ? second : first;
}
