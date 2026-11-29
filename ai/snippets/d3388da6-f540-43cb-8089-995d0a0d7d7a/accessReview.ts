// アクセス権の棚卸し（ユーザーとロールの点検）: 退職者・休職者のアカウントが残っていないか、長期間使われていないアカウント、
// 管理者権限の過剰、多要素認証の未設定、共有アカウント、人事の名簿にいないアカウントを一覧にする。自己完結（外部依存なし）。

export interface Account {
  id: string;
  /** 人事の識別子（社員番号など）。共有・サービスアカウントは null */
  employeeId: string | null;
  enabled: boolean;
  roles: readonly string[];
  /** 最後にログインした時刻（ミリ秒）。一度も無ければ null */
  lastLoginAt: number | null;
  mfa: boolean;
  /** 共有アカウント・サービスアカウントか */
  shared?: boolean;
  /** 作成時刻（ミリ秒） */
  createdAt?: number;
}

export interface HrRecord {
  employeeId: string;
  status: "active" | "leave" | "terminated";
  /** 退職日・休職開始日（ミリ秒） */
  statusSince?: number;
}

export type FindingKind =
  | "terminated-enabled"
  | "on-leave-enabled"
  | "not-in-hr"
  | "dormant"
  | "never-logged-in"
  | "admin-no-mfa"
  | "no-mfa"
  | "shared-admin"
  | "too-many-roles";

export interface Finding {
  kind: FindingKind;
  accountId: string;
  severity: "high" | "medium" | "low";
  detail: string;
}

export interface ReviewOptions {
  /** 現在時刻（ミリ秒） */
  now: number;
  /** 未使用とみなす日数（既定 90） */
  dormantDays?: number;
  /** 管理者とみなすロール（既定 admin / owner） */
  adminRoles?: readonly string[];
  /** 1 人あたりのロール数の上限（既定 5） */
  maxRoles?: number;
  /** 作成から何日たてば「一度もログインしていない」を指摘するか（既定 30） */
  neverLoggedInGraceDays?: number;
}

export class ReviewError extends Error {}
const DAY = 86_400_000;

export function reviewAccess(
  accounts: readonly Account[],
  hr: readonly HrRecord[],
  opts: ReviewOptions,
): Finding[] {
  if (!Number.isFinite(opts.now)) throw new ReviewError("now が不正です");
  const dormantDays = opts.dormantDays ?? 90;
  const adminRoles = new Set(opts.adminRoles ?? ["admin", "owner"]);
  const maxRoles = opts.maxRoles ?? 5;
  const grace = opts.neverLoggedInGraceDays ?? 30;
  const byEmployee = new Map(hr.map((h) => [h.employeeId, h]));
  const out: Finding[] = [];
  const add = (
    kind: FindingKind,
    a: Account,
    severity: Finding["severity"],
    detail: string,
  ) => out.push({ kind, accountId: a.id, severity, detail });
  for (const a of accounts) {
    const isAdmin = a.roles.some((r) => adminRoles.has(r));
    if (a.enabled) {
      if (a.employeeId !== null) {
        const h = byEmployee.get(a.employeeId);
        if (!h)
          add(
            "not-in-hr",
            a,
            "high",
            `人事の名簿にない社員番号です: ${a.employeeId}`,
          );
        else if (h.status === "terminated")
          add(
            "terminated-enabled",
            a,
            "high",
            "退職者のアカウントが有効なままです",
          );
        else if (h.status === "leave")
          add(
            "on-leave-enabled",
            a,
            isAdmin ? "high" : "medium",
            "休職中の社員のアカウントが有効です",
          );
      }
      if (a.lastLoginAt === null) {
        if (a.createdAt !== undefined && opts.now - a.createdAt > grace * DAY)
          add(
            "never-logged-in",
            a,
            "low",
            `作成から ${grace} 日以上、一度もログインしていません`,
          );
      } else if (opts.now - a.lastLoginAt > dormantDays * DAY) {
        add(
          "dormant",
          a,
          isAdmin ? "high" : "medium",
          `${Math.floor((opts.now - a.lastLoginAt) / DAY)} 日間ログインしていません`,
        );
      }
      if (!a.mfa)
        add(
          isAdmin ? "admin-no-mfa" : "no-mfa",
          a,
          isAdmin ? "high" : "low",
          "多要素認証が未設定です",
        );
      if (a.shared && isAdmin)
        add(
          "shared-admin",
          a,
          "high",
          "共有アカウントに管理者権限があります（誰の操作か追えません）",
        );
    }
    if (a.roles.length > maxRoles)
      add(
        "too-many-roles",
        a,
        "low",
        `ロールが ${a.roles.length} 個あります（上限 ${maxRoles}）`,
      );
  }
  const rank = { high: 0, medium: 1, low: 2 } as const;
  return out.sort(
    (x, y) =>
      rank[x.severity] - rank[y.severity] ||
      x.accountId.localeCompare(y.accountId) ||
      x.kind.localeCompare(y.kind),
  );
}

/** 重大度ごとの件数 */
export function summarize(findings: readonly Finding[]): {
  high: number;
  medium: number;
  low: number;
  accounts: number;
} {
  return {
    high: findings.filter((f) => f.severity === "high").length,
    medium: findings.filter((f) => f.severity === "medium").length,
    low: findings.filter((f) => f.severity === "low").length,
    accounts: new Set(findings.map((f) => f.accountId)).size,
  };
}
