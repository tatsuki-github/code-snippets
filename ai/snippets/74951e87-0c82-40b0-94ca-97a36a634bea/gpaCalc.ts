// 成績の GPA 計算: 点数から評定（秀・優・良・可・不可）とグレードポイントを出し、単位数で重み付けした GPA・取得単位・
// 学期ごとと通算を求める。評定の境界・ポイントは学校の規程を引数で渡す（既定は一般的な 100 点満点の表）。自己完結。

export interface GradeBand {
  /** この点数以上 */
  minScore: number;
  label: string;
  /** グレードポイント（例: 4.0） */
  points: number;
  /** 単位が取得できる評定か */
  passing: boolean;
}

/** 既定: 秀 90〜 4.0 / 優 80〜 3.0 / 良 70〜 2.0 / 可 60〜 1.0 / 不可 0〜 0.0 */
export const DEFAULT_BANDS: readonly GradeBand[] = [
  { minScore: 90, label: "秀", points: 4, passing: true },
  { minScore: 80, label: "優", points: 3, passing: true },
  { minScore: 70, label: "良", points: 2, passing: true },
  { minScore: 60, label: "可", points: 1, passing: true },
  { minScore: 0, label: "不可", points: 0, passing: false },
];

export interface CourseResult {
  name: string;
  /** 学期の識別子（例: "2025-前期"）。通算だけなら省略可 */
  term?: string;
  credits: number;
  /** 点数（0〜100）。履修取消などで評価対象外なら null */
  score: number | null;
}

export interface GpaSummary {
  gpa: number | null;
  /** GPA の分母になった単位数 */
  gradedCredits: number;
  /** 取得した単位数（合格した科目の合計） */
  earnedCredits: number;
}

export class GpaError extends Error {}

export function gradeFor(
  score: number,
  bands: readonly GradeBand[] = DEFAULT_BANDS,
): GradeBand {
  if (!Number.isFinite(score) || score < 0 || score > 100)
    throw new GpaError(`点数は 0〜100 にしてください: ${score}`);
  const sorted = [...bands].sort((a, b) => b.minScore - a.minScore);
  const band = sorted.find((b) => score >= b.minScore);
  if (!band) throw new GpaError("評定の表に 0 点からの区分がありません");
  return band;
}

export interface GpaOptions {
  bands?: readonly GradeBand[];
  /** 小数の桁数（既定 2）。四捨五入 */
  digits?: number;
}

export function summarize(
  courses: readonly CourseResult[],
  opts: GpaOptions = {},
): GpaSummary {
  const bands = opts.bands ?? DEFAULT_BANDS;
  const digits = opts.digits ?? 2;
  let points = 0;
  let graded = 0;
  let earned = 0;
  for (const c of courses) {
    if (!(c.credits > 0))
      throw new GpaError(`単位数は正の数にしてください: ${c.name}`);
    if (c.score === null) continue; // 評価対象外
    const g = gradeFor(c.score, bands);
    points += g.points * c.credits;
    graded += c.credits;
    if (g.passing) earned += c.credits;
  }
  const f = 10 ** digits;
  return {
    gpa: graded === 0 ? null : Math.round((points / graded) * f) / f,
    gradedCredits: graded,
    earnedCredits: earned,
  };
}

/** 学期ごとの GPA と通算。term が無い科目は "(なし)" にまとめる。 */
export function summarizeByTerm(
  courses: readonly CourseResult[],
  opts: GpaOptions = {},
): { terms: Record<string, GpaSummary>; total: GpaSummary } {
  const groups = new Map<string, CourseResult[]>();
  for (const c of courses) {
    const key = c.term ?? "(なし)";
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  const terms: Record<string, GpaSummary> = {};
  for (const [k, v] of [...groups].sort((a, b) => a[0].localeCompare(b[0])))
    terms[k] = summarize(v, opts);
  return { terms, total: summarize(courses, opts) };
}
