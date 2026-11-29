import { describe, expect, it } from "vitest";
import {
  MaintenanceError,
  bannerText,
  findOverlaps,
  formatDuration,
  maintenanceStatus,
  occurrences,
  type MaintenanceWindow,
} from "./maintenanceWindow";

const JST = 540;
const H = 3_600_000;
const weekly: MaintenanceWindow = {
  kind: "weekly",
  id: "w",
  title: "定期",
  weekday: 3,
  startMinute: 120,
  durationMinutes: 60,
}; // 毎週水曜 2:00〜3:00（現地）
const once: MaintenanceWindow = {
  kind: "once",
  id: "o",
  title: "更新",
  start: Date.UTC(2026, 5, 14, 15, 0),
  end: Date.UTC(2026, 5, 14, 18, 0),
};

describe("maintenanceWindow", () => {
  it("毎週の予定を現地時間の曜日・時刻で展開する（日本時間の水曜 2:00 = UTC 火曜 17:00）", () => {
    const occ = occurrences(
      [weekly],
      Date.UTC(2026, 5, 8),
      Date.UTC(2026, 5, 15),
      JST,
    );
    expect(occ.map((o) => new Date(o.start).toISOString())).toEqual([
      "2026-06-09T17:00:00.000Z",
    ]);
    expect(occ[0]!.end - occ[0]!.start).toBe(H);
  });
  it("単発の予定は期間に重なるものだけ", () => {
    expect(
      occurrences(
        [once],
        Date.UTC(2026, 5, 14, 17, 0),
        Date.UTC(2026, 5, 15),
      ).map((o) => o.id),
    ).toEqual(["o"]);
    expect(
      occurrences([once], Date.UTC(2026, 5, 14, 18, 0), Date.UTC(2026, 5, 15)),
    ).toEqual([]);
  });
  it("状態: 実施中 → 予告中（告知期間内）→ なし", () => {
    const at = (iso: string) =>
      maintenanceStatus([weekly], {
        now: Date.parse(iso),
        timezoneOffsetMinutes: JST,
      });
    expect(at("2026-06-09T17:30:00Z")).toMatchObject({
      state: "active",
      endsInMs: 30 * 60_000,
    });
    expect(at("2026-06-09T16:30:00Z")).toMatchObject({
      state: "upcoming",
      startsInMs: 30 * 60_000,
    });
    expect(at("2026-06-08T00:00:00Z").state).toBe("none"); // 告知期間（24 時間）の外
    expect(at("2026-06-09T18:00:00Z").state).toBe("none"); // 終了ちょうど
  });
  it("告知期間は変えられる", () => {
    const s = maintenanceStatus([weekly], {
      now: Date.parse("2026-06-08T00:00:00Z"),
      timezoneOffsetMinutes: JST,
      noticeBeforeMs: 48 * H,
    });
    expect(s.state).toBe("upcoming");
  });
  it("残り時間の表示", () => {
    expect(formatDuration(45 * 60_000)).toBe("45 分");
    expect(formatDuration(125 * 60_000)).toBe("2 時間 5 分");
    expect(formatDuration(27 * H)).toBe("1 日 3 時間");
    expect(formatDuration(10_000)).toBe("1 分");
    expect(formatDuration(0)).toBe("1 分未満");
  });
  it("バナーの文面: 予告・実施中・なし", () => {
    const up = maintenanceStatus([weekly], {
      now: Date.parse("2026-06-09T16:30:00Z"),
      timezoneOffsetMinutes: JST,
    });
    expect(bannerText(up, JST)).toBe(
      "6/10 02:00 〜 6/10 03:00 にメンテナンスを行います（定期）。開始まであと 30 分。",
    );
    const act = maintenanceStatus([weekly], {
      now: Date.parse("2026-06-09T17:30:00Z"),
      timezoneOffsetMinutes: JST,
    });
    expect(bannerText(act, JST)).toBe(
      "メンテナンス中です（定期）。あと 30 分 で終了予定です。",
    );
    expect(bannerText({ state: "none" })).toBeNull();
  });
  it("予定どうしの重なりを検出する", () => {
    const a = { id: "a", title: "A", start: 0, end: 10 };
    const b = { id: "b", title: "B", start: 5, end: 15 };
    const c = { id: "c", title: "C", start: 10, end: 20 };
    expect(findOverlaps([a, b, c]).map(([x, y]) => x.id + y.id)).toEqual([
      "ab",
      "bc",
    ]);
  });
  it("不正な予定は拒否する", () => {
    expect(() => occurrences([{ ...once, end: once.start }], 0, 1)).toThrow(
      MaintenanceError,
    );
    expect(() =>
      occurrences([{ ...weekly, weekday: 7 } as MaintenanceWindow], 0, 1),
    ).toThrow(MaintenanceError);
    expect(() => occurrences([weekly], 5, 5)).toThrow(MaintenanceError);
  });
});
