/**
 * 自己整合性（self-consistency）: 同じ質問に複数回答えさせ、多数決で答えと確信度を決める
 *
 * - 答えを正規化してから数える（全角半角・大文字小文字・前後の空白と句読点・「1,000」と「1000」・「はい」と「yes」の同一視など）
 * - 数値の答えは許容誤差（相対・絶対）の範囲で同じとみなせる
 * - 結果: 最多の答え・票数・一致率（確信度の目安）・同票か・票の内訳。一致率がしきい値未満なら「人の確認へ」の判断に使う
 * - sampleUntilConfident: 1 回ずつ答えを取りに行き、残りの回数で逆転できなくなったら打ち切る（API の費用を抑える）
 */

export interface VoteOptions {
  /** 数値として比べる（"約 1,200 円" → 1200） */
  numeric?: boolean;
  relativeTolerance?: number;
  absoluteTolerance?: number;
  /** 同じ意味の答えの対応（正規化後の文字列 → 代表の答え） */
  synonyms?: Record<string, string>;
}

const DEFAULT_SYNONYMS: Record<string, string> = { yes: 'yes', はい: 'yes', true: 'yes', 正しい: 'yes', no: 'no', いいえ: 'no', false: 'no', 誤り: 'no' };

export function normalizeAnswer(answer: string, synonyms: Record<string, string> = DEFAULT_SYNONYMS): string {
  const s = answer.normalize('NFKC').trim().toLowerCase().replace(/^[「『"'(（\s]+|[」』"')）。．.!！?？、,\s]+$/g, '').replace(/\s+/g, ' ');
  return synonyms[s] ?? s;
}

export function parseNumber(answer: string): number | null {
  const m = /-?\d[\d,]*(?:\.\d+)?/.exec(answer.normalize('NFKC'));
  return m ? Number(m[0].replace(/,/g, '')) : null;
}

export interface VoteResult {
  answer: string | null;
  votes: number;
  total: number;
  agreement: number;
  tie: boolean;
  /** 正規化した答え → 票数（多い順）。各グループの元の回答の例も付ける */
  breakdown: { answer: string; votes: number; examples: string[] }[];
  /** 答えにならなかった回答（数値モードで数字が無い等） */
  invalid: number;
}

export function vote(answers: string[], opts: VoteOptions = {}): VoteResult {
  const { numeric = false, relativeTolerance = 0, absoluteTolerance = 0, synonyms } = opts;
  const groups: { key: string; value?: number; votes: number; examples: string[] }[] = [];
  let invalid = 0;
  for (const a of answers) {
    if (numeric) {
      const v = parseNumber(a);
      if (v === null) {
        invalid++;
        continue;
      }
      const g = groups.find((x) => Math.abs(x.value! - v) <= Math.max(absoluteTolerance, relativeTolerance * Math.max(Math.abs(x.value!), Math.abs(v))));
      if (g) {
        g.votes++;
        if (g.examples.length < 3) g.examples.push(a);
      } else groups.push({ key: String(v), value: v, votes: 1, examples: [a] });
    } else {
      const key = normalizeAnswer(a, synonyms ? { ...DEFAULT_SYNONYMS, ...synonyms } : DEFAULT_SYNONYMS);
      if (!key) {
        invalid++;
        continue;
      }
      const g = groups.find((x) => x.key === key);
      if (g) {
        g.votes++;
        if (g.examples.length < 3) g.examples.push(a);
      } else groups.push({ key, votes: 1, examples: [a] });
    }
  }
  // 同じ票数なら先に出た答えを上に（安定）
  const sorted = groups.map((g, i) => ({ g, i })).sort((a, b) => b.g.votes - a.g.votes || a.i - b.i).map((x) => x.g);
  const total = answers.length - invalid;
  const top = sorted[0];
  return {
    answer: top ? top.key : null,
    votes: top?.votes ?? 0,
    total,
    agreement: top && total ? top.votes / total : 0,
    tie: sorted.length > 1 && sorted[1]!.votes === top!.votes,
    breakdown: sorted.map((g) => ({ answer: g.key, votes: g.votes, examples: g.examples })),
    invalid,
  };
}

/**
 * 答えを 1 つずつ取り、minSamples 以上取ったあと、残りの回数で 2 位が追いつけなくなるか、
 * 一致率が targetAgreement 以上になったら止める
 */
export async function sampleUntilConfident(sample: (i: number) => Promise<string>, { minSamples = 3, maxSamples = 9, targetAgreement = 0.8, ...voteOpts }: VoteOptions & { minSamples?: number; maxSamples?: number; targetAgreement?: number } = {}): Promise<VoteResult & { samples: number; stoppedEarly: boolean }> {
  const answers: string[] = [];
  for (let i = 0; i < maxSamples; i++) {
    answers.push(await sample(i));
    if (answers.length < minSamples) continue;
    const r = vote(answers, voteOpts);
    const remaining = maxSamples - answers.length;
    const second = r.breakdown[1]?.votes ?? 0;
    const decided = r.votes > second + remaining;
    if ((decided || r.agreement >= targetAgreement) && !r.tie) return { ...r, samples: answers.length, stoppedEarly: remaining > 0 };
  }
  return { ...vote(answers, voteOpts), samples: answers.length, stoppedEarly: false };
}
