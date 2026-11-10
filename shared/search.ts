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

/** Deterministic Japanese/English keyword search shared by UI, HTTP and MCP. */
export function rankSnippets(
  snippets: Snippet[],
  query: string,
  prior: (snippet: Snippet) => number = () => 0,
) {
  const phrase = normalize(query).trim().replace(/\s+/g, " ");
  const terms = [...new Set(phrase.split(" ").filter(Boolean))];
  const documents = snippets.map((snippet) => {
    const names = [
      snippet.title,
      ...snippet.reuse.aliases,
      ...snippet.reuse.exports.map((symbol) => symbol.name),
    ].map(normalize);
    const primary = names.concat(snippet.tags.map(normalize)).join(" ");
    const secondary = normalize(
      [
        snippet.reuse.purpose,
        ...snippet.reuse.useCases,
        snippet.description,
        ...(snippet.reuse.limitations ?? []),
      ].join(" "),
    );
    let code: string | undefined;
    return {
      snippet,
      exact: names.includes(phrase),
      score(term: string) {
        if (names.includes(term)) return 8;
        if (primary.includes(term)) return 5;
        if (secondary.includes(term)) return 2;
        code ??= normalize(
          snippet.files
            .filter((file) => file.role === "implementation")
            .map((file) => file.code)
            .join("\n"),
        );
        return code.includes(term) ? 1 : 0;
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
  return pool
    .map(({ exact, scores, ...entry }) => ({
      ...entry,
      exact,
      mode,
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
        prior(b.snippet) - prior(a.snippet) ||
        a.snippet.title.localeCompare(b.snippet.title, "ja") ||
        a.snippet.id.localeCompare(b.snippet.id),
    );
}
