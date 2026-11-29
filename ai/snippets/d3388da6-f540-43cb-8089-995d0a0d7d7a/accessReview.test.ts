import { describe, expect, it } from "vitest";
import {
  ReviewError,
  reviewAccess,
  summarize,
  type Account,
  type HrRecord,
} from "./accessReview";

const DAY = 86_400_000;
const now = Date.UTC(2026, 5, 1);
const acc = (over: Partial<Account> & { id: string }): Account => ({
  employeeId: "E1",
  enabled: true,
  roles: ["member"],
  lastLoginAt: now - DAY,
  mfa: true,
  ...over,
});
const hr: HrRecord[] = [
  { employeeId: "E1", status: "active" },
  { employeeId: "E2", status: "terminated" },
  { employeeId: "E3", status: "leave" },
];
const kinds = (accounts: Account[], o = {}) =>
  reviewAccess(accounts, hr, { now, ...o }).map(
    (f) => `${f.accountId}:${f.kind}`,
  );

describe("accessReview", () => {
  it("問題の無いアカウントは指摘なし", () => {
    expect(kinds([acc({ id: "ok" })])).toEqual([]);
  });
  it("退職者・休職者・人事の名簿にいないアカウントが有効なら指摘", () => {
    expect(kinds([acc({ id: "a", employeeId: "E2" })])).toEqual([
      "a:terminated-enabled",
    ]);
    expect(kinds([acc({ id: "b", employeeId: "E3" })])).toEqual([
      "b:on-leave-enabled",
    ]);
    expect(kinds([acc({ id: "c", employeeId: "E99" })])).toEqual([
      "c:not-in-hr",
    ]);
  });
  it("無効化済みのアカウントは退職者でも指摘しない", () => {
    expect(
      kinds([acc({ id: "a", employeeId: "E2", enabled: false, mfa: false })]),
    ).toEqual([]);
  });
  it("長期間ログインしていない・一度もログインしていない（作成から猶予後）", () => {
    expect(kinds([acc({ id: "a", lastLoginAt: now - 91 * DAY })])).toEqual([
      "a:dormant",
    ]);
    expect(kinds([acc({ id: "a", lastLoginAt: now - 90 * DAY })])).toEqual([]);
    expect(
      kinds([acc({ id: "n", lastLoginAt: null, createdAt: now - 40 * DAY })]),
    ).toEqual(["n:never-logged-in"]);
    expect(
      kinds([acc({ id: "n", lastLoginAt: null, createdAt: now - 10 * DAY })]),
    ).toEqual([]);
  });
  it("管理者は未使用・MFA なしを重大（high）に、一般は軽く扱う", () => {
    const f = reviewAccess(
      [
        acc({
          id: "adm",
          roles: ["admin"],
          mfa: false,
          lastLoginAt: now - 200 * DAY,
        }),
        acc({ id: "usr", mfa: false }),
      ],
      hr,
      { now },
    );
    expect(f.map((x) => [x.accountId, x.kind, x.severity])).toEqual([
      ["adm", "admin-no-mfa", "high"],
      ["adm", "dormant", "high"],
      ["usr", "no-mfa", "low"],
    ]);
  });
  it("共有アカウントの管理者権限、ロールの過多", () => {
    expect(
      kinds([
        acc({ id: "s", employeeId: null, roles: ["admin"], shared: true }),
      ]),
    ).toEqual(["s:shared-admin"]);
    expect(
      kinds([acc({ id: "r", roles: ["a", "b", "c", "d", "e", "f"] })]),
    ).toEqual(["r:too-many-roles"]);
    expect(
      kinds([acc({ id: "r", roles: ["a", "b", "c"] })], { maxRoles: 2 }),
    ).toEqual(["r:too-many-roles"]);
  });
  it("重大度順に並べ、件数を集計する。不正な now は拒否", () => {
    const f = reviewAccess(
      [acc({ id: "x", employeeId: "E2" }), acc({ id: "y", mfa: false })],
      hr,
      { now },
    );
    expect(f.map((x) => x.severity)).toEqual(["high", "low"]);
    expect(summarize(f)).toEqual({ high: 1, medium: 0, low: 1, accounts: 2 });
    expect(() => reviewAccess([], hr, { now: NaN })).toThrow(ReviewError);
  });
});
