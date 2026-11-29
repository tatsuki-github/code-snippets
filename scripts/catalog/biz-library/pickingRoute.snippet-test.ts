import { describe, expect, it } from "vitest";
import {
  PickingError,
  mergeLines,
  planPicking,
  sShapeOrder,
  type PickLine,
} from "./pickingRoute";

const L = (
  sku: string,
  aisle: number,
  bay: number,
  zone = "A",
  qty = 1,
  level?: number,
): PickLine => ({ sku, qty, zone, aisle, bay, level });

describe("pickingRoute", () => {
  it("蛇行: 1 本目は手前から奥、2 本目は奥から手前、3 本目は手前から奥", () => {
    const order = sShapeOrder([
      L("a", 1, 8),
      L("b", 1, 2),
      L("c", 2, 3),
      L("d", 2, 9),
      L("e", 3, 5),
    ]);
    expect(order.map((l) => l.sku)).toEqual(["b", "a", "d", "c", "e"]);
  });
  it("同じ間口は段の低い順", () => {
    const order = sShapeOrder([
      L("hi", 1, 4, "A", 1, 3),
      L("lo", 1, 4, "A", 1, 1),
    ]);
    expect(order.map((l) => l.sku)).toEqual(["lo", "hi"]);
  });
  it("ゾーンごとに分けて名前順に返す", () => {
    const r = planPicking([L("a", 1, 1, "B"), L("b", 1, 2, "A")]);
    expect(r.map((x) => x.zone)).toEqual(["A", "B"]);
  });
  it("歩行距離: 通路内は間口の差、通路をまたぐときは近い端まで行って渡る", () => {
    // 通路 1 の bay 8 まで 8m、続けて通路 2 の bay 9: 端（奥）まで aisleLength(10) − 8 = 2m、渡って 3m、奥から bay 9 へ 1m
    const r = planPicking([L("a", 1, 8), L("b", 2, 9), L("pad", 3, 10)]);
    expect(r[0]!.order.map((l) => l.sku)).toEqual(["a", "b", "pad"]);
    expect(r[0]!.distanceM).toBe(
      8 +
        (2 + 3 + 1) +
        /* 2→3: 奥(9)から手前の bay10 は奥側なので 1 + 3 + 0 */ (1 + 3 + 0),
    );
  });
  it("同じ通路の中だけなら間口の差を足し、行が無ければ距離 0", () => {
    expect(planPicking([L("a", 1, 2), L("b", 1, 7)])[0]!.distanceM).toBe(2 + 5);
    expect(planPicking([])).toEqual([]);
  });
  it("同じ場所・同じ SKU の行をまとめ、不正な入力は拒否する", () => {
    const merged = mergeLines([
      L("a", 1, 1, "A", 2),
      L("a", 1, 1, "A", 3),
      L("b", 1, 1, "A", 1),
    ]);
    expect(merged.map((l) => [l.sku, l.qty])).toEqual([
      ["a", 5],
      ["b", 1],
    ]);
    expect(() => planPicking([L("a", 1, 1, "A", 0)])).toThrow(PickingError);
    expect(() => planPicking([L("a", -1, 1)])).toThrow(PickingError);
    expect(() => planPicking([L("a", 1, 1)], { aisleWidthM: 0 })).toThrow(
      PickingError,
    );
  });
});
