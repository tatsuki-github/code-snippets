/**
 * 確認テスト（eラーニング・社内研修・資格試験の練習）の出題と採点。
 * 受験ごとの種（受験 ID）から設問・選択肢の並びを決めるので、再読み込みしても順番が変わらず、受験者ごとに並びが違う。
 * 採点は整数の点数で行い、合格判定に小数の誤差が入らない。受験回数と再受験までの間隔の判定つき。保存先に依存しない純粋関数。
 */
export type Question =
  | { id: string; kind: 'single'; points?: number; choices: readonly string[]; answer: string }
  | { id: string; kind: 'multiple'; points?: number; choices: readonly string[]; answer: readonly string[]; partial?: boolean }
  | { id: string; kind: 'text'; points?: number; answer: readonly string[] };
export type Answers = Record<string, string | readonly string[] | undefined>;
export type QuestionResult = { id: string; earned: number; points: number; correct: boolean; answered: boolean };
export type GradeResult = { earned: number; total: number; percent: number; passed: boolean; results: QuestionResult[] };

/** 文字列から 32bit の種を作る（暗号用途ではない。並び順の再現用）。 */
function seedOf(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** 種から決まる並べ替え（Fisher-Yates）。元の配列は変更しない。 */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  const out = [...items];
  const r = rng(seedOf(seed));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** 出題の定義を検査する（登録時に呼ぶ）。空なら問題なし。 */
export function validateQuestions(qs: readonly Question[]): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  for (const q of qs) {
    if (ids.has(q.id)) errs.push(`設問 ID が重複しています: ${q.id}`);
    ids.add(q.id);
    const pts = q.points ?? 1;
    if (!Number.isInteger(pts) || pts < 1) errs.push(`${q.id}: 配点は 1 以上の整数にしてください`);
    if (q.kind === 'text') {
      if (q.answer.length === 0 || q.answer.some((a) => normalizeText(a) === '')) errs.push(`${q.id}: 正解の文字列がありません`);
      continue;
    }
    if (new Set(q.choices).size !== q.choices.length) errs.push(`${q.id}: 選択肢が重複しています`);
    if (q.choices.length < 2) errs.push(`${q.id}: 選択肢は 2 つ以上必要です`);
    const ans = q.kind === 'single' ? [q.answer] : q.answer;
    if (ans.length === 0) errs.push(`${q.id}: 正解がありません`);
    for (const a of ans) if (!q.choices.includes(a)) errs.push(`${q.id}: 正解「${a}」が選択肢にありません`);
    if (q.kind === 'multiple' && new Set(ans).size !== ans.length) errs.push(`${q.id}: 正解が重複しています`);
  }
  return errs;
}

/**
 * 受験者に見せる問題を作る（正解は含めない）。pick を指定すると問題数を絞る（問題バンクからの抽選）。
 * 同じ seed なら同じ並び。seed には推測されにくい受験 ID を使う（受験者名などにしない）。
 */
export function buildAttempt(qs: readonly Question[], o: { seed: string; pick?: number; shuffleChoices?: boolean }) {
  const chosen = seededShuffle(qs, `${o.seed}:q`).slice(0, o.pick ?? qs.length);
  return chosen.map((q) => ({
    id: q.id,
    kind: q.kind,
    points: q.points ?? 1,
    choices: q.kind === 'text' ? undefined : o.shuffleChoices === false ? [...q.choices] : seededShuffle(q.choices, `${o.seed}:${q.id}`),
  }));
}

/** 記述式の比較用: 全角/半角・大文字/小文字・前後と連続の空白の違いを無視する。 */
export const normalizeText = (s: string) => s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * 採点。questionIds を渡すと、その受験で出題した設問だけを数える（抽選した問題の外の回答は無視する）。
 * 複数選択は既定で全問正解のみ得点。partial: true なら（正しく選んだ数 − 誤って選んだ数）÷ 正解数 × 配点（0 未満は 0、端数切り捨て）。
 * 合格は earned / total >= passPercent / 100 を整数で判定する。
 */
export function grade(qs: readonly Question[], answers: Answers, o: { passPercent: number; questionIds?: readonly string[] }): GradeResult {
  if (!Number.isInteger(o.passPercent) || o.passPercent < 0 || o.passPercent > 100) throw new RangeError('passPercent must be an integer 0-100');
  const scope = o.questionIds ? new Set(o.questionIds) : null;
  const target = scope ? qs.filter((q) => scope.has(q.id)) : [...qs];
  if (scope && target.length !== scope.size) throw new RangeError('questionIds contains unknown question');
  const results = target.map((q): QuestionResult => {
    const points = q.points ?? 1;
    const raw = Object.hasOwn(answers, q.id) ? answers[q.id] : undefined;
    const answered = raw !== undefined && !(Array.isArray(raw) && raw.length === 0) && raw !== '';
    let earned = 0;
    if (answered) {
      if (q.kind === 'single') earned = raw === q.answer ? points : 0;
      else if (q.kind === 'text') earned = typeof raw === 'string' && q.answer.some((a) => normalizeText(a) === normalizeText(raw)) ? points : 0;
      else {
        const picked = new Set(Array.isArray(raw) ? raw.filter((x) => q.choices.includes(x)) : []);
        const right = new Set(q.answer);
        const hit = [...picked].filter((x) => right.has(x)).length;
        const wrong = picked.size - hit;
        if (q.partial) earned = Math.max(0, Math.floor(((hit - wrong) * points) / right.size));
        else earned = hit === right.size && wrong === 0 ? points : 0;
      }
    }
    return { id: q.id, earned, points, correct: earned === points, answered };
  });
  const earned = results.reduce((s, r) => s + r.earned, 0);
  const total = results.reduce((s, r) => s + r.points, 0);
  return { earned, total, percent: total === 0 ? 0 : Math.floor((earned * 100) / total), passed: total > 0 && earned * 100 >= o.passPercent * total, results };
}

/**
 * 受験できるか。合格済み・回数の上限・前回の終了から cooldownMin 分以内・受験中（未提出）があれば不可。
 * history は提出済み・受験中を含むその人のこのテストの受験記録。
 */
export function canAttempt(history: readonly { startedAt: Date; submittedAt?: Date | null; passed?: boolean | null }[], o: { now: Date; maxAttempts?: number; cooldownMin?: number; allowAfterPass?: boolean }):
  { ok: true } | { ok: false; reason: 'passed' | 'in_progress' | 'max_attempts' | 'cooldown'; nextAt?: Date } {
  if (!o.allowAfterPass && history.some((h) => h.passed)) return { ok: false, reason: 'passed' };
  if (history.some((h) => !h.submittedAt)) return { ok: false, reason: 'in_progress' };
  if (o.maxAttempts !== undefined && history.length >= o.maxAttempts) return { ok: false, reason: 'max_attempts' };
  const last = history.reduce<Date | null>((m, h) => (h.submittedAt && (!m || h.submittedAt > m) ? h.submittedAt : m), null);
  if (o.cooldownMin && last) {
    const nextAt = new Date(last.getTime() + o.cooldownMin * 60_000);
    if (o.now < nextAt) return { ok: false, reason: 'cooldown', nextAt };
  }
  return { ok: true };
}
