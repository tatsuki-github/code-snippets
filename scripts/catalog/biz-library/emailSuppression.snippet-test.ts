import { describe, expect, it } from "vitest";
import {
  buildSuppressions,
  filterRecipients,
  normalizeEmail,
  type MailEvent,
} from "./emailSuppression";

const D = 24 * 3600 * 1000;
const ev = (
  email: string,
  type: MailEvent["type"],
  day: number,
): MailEvent => ({ email, type, at: day * D });

describe("emailSuppression", () => {
  it("ハードバウンス・苦情・配信停止は 1 回で停止", () => {
    const r = buildSuppressions([
      ev("a@x.com", "hard_bounce", 1),
      ev("b@x.com", "complaint", 2),
      ev("c@x.com", "unsubscribe", 3),
    ]);
    expect(r.map((s) => s.reason)).toEqual([
      "hard_bounce",
      "complaint",
      "unsubscribe",
    ]);
  });
  it("ソフトバウンスは期間内に 3 回で停止、期間外は数えない", () => {
    expect(
      buildSuppressions([
        ev("a@x.com", "soft_bounce", 1),
        ev("a@x.com", "soft_bounce", 2),
      ]),
    ).toEqual([]);
    expect(
      buildSuppressions([
        ev("a@x.com", "soft_bounce", 1),
        ev("a@x.com", "soft_bounce", 2),
        ev("a@x.com", "soft_bounce", 3),
      ])[0],
    ).toMatchObject({ reason: "soft_bounce_limit", since: 3 * D });
    expect(
      buildSuppressions([
        ev("a@x.com", "soft_bounce", 1),
        ev("a@x.com", "soft_bounce", 5),
        ev("a@x.com", "soft_bounce", 10),
      ]),
    ).toEqual([]);
  });
  it("配信成功でソフトバウンスの回数は戻る", () => {
    expect(
      buildSuppressions([
        ev("a@x.com", "soft_bounce", 1),
        ev("a@x.com", "soft_bounce", 2),
        ev("a@x.com", "delivered", 3),
        ev("a@x.com", "soft_bounce", 4),
      ]),
    ).toEqual([]);
  });
  it("入力の順序に関わらず時刻順に処理し、最初の理由を保つ", () => {
    const r = buildSuppressions([
      ev("a@x.com", "complaint", 5),
      ev("A@X.com", "hard_bounce", 2),
    ]);
    expect(r).toEqual([
      { email: "a@x.com", reason: "hard_bounce", since: 2 * D },
    ]);
  });
  it("宛先から停止対象・重複・不正を除く", () => {
    const list = buildSuppressions([ev("a@x.com", "hard_bounce", 1)]);
    expect(
      filterRecipients([" A@x.com", "b@x.com", "B@x.com", "bad"], list),
    ).toEqual({
      send: ["b@x.com"],
      skipped: [
        { email: "a@x.com", reason: "hard_bounce" },
        { email: "b@x.com", reason: "duplicate" },
        { email: "bad", reason: "invalid" },
      ],
    });
  });
  it("不正な設定・アドレスは拒否する", () => {
    expect(() => buildSuppressions([], { softBounceLimit: 0 })).toThrow(
      RangeError,
    );
    expect(() => buildSuppressions([], { softBounceWindowMs: 0 })).toThrow(
      RangeError,
    );
    expect(() => normalizeEmail("nope")).toThrow(TypeError);
  });
});
