// 倉庫のピッキング順序: 棚の位置（ゾーン・通路・間口・段）から、通路を蛇行（S 字）して回る順に並べ替え、
// 歩く距離の目安を出す。ゾーンごとのバッチ分けにも対応。自己完結（外部依存なし）。

export interface PickLine {
  sku: string;
  qty: number;
  /** ゾーン（"A" など。ゾーン順に回る） */
  zone: string;
  /** 通路の番号（小さい方から） */
  aisle: number;
  /** 通路内の位置（入口からの間口の番号。小さいほど手前） */
  bay: number;
  /** 段（低い順に取る・重い物は下の段にあるとして先に取るのは呼び出し側で並べる） */
  level?: number;
}

export interface RouteOptions {
  /** 通路の間隔（メートル。既定 3） */
  aisleWidthM?: number;
  /** 間口 1 つの幅（メートル。既定 1） */
  bayWidthM?: number;
  /** 通路の長さ（間口の数。反対側へ抜ける移動に使う。既定は最大の bay） */
  aisleLengthBays?: number;
}

export interface PickRoute {
  zone: string;
  order: PickLine[];
  /** 歩行距離の目安（メートル。通路間の移動 + 通路内の移動） */
  distanceM: number;
}

export class PickingError extends Error {}

/** 蛇行（S 字）の順序: 通路を番号順に、奇数番目の通路は手前から奥へ、偶数番目は奥から手前へ。同じ場所は段の低い順。 */
export function sShapeOrder(lines: readonly PickLine[]): PickLine[] {
  const aisles = [...new Set(lines.map((l) => l.aisle))].sort((a, b) => a - b);
  const out: PickLine[] = [];
  aisles.forEach((a, i) => {
    const inAisle = lines
      .filter((l) => l.aisle === a)
      .sort((x, y) => x.bay - y.bay || (x.level ?? 0) - (y.level ?? 0));
    out.push(...(i % 2 === 0 ? inAisle : inAisle.reverse()));
  });
  return out;
}

function distance(
  order: readonly PickLine[],
  opt: Required<Pick<RouteOptions, "aisleWidthM" | "bayWidthM">> & {
    aisleLengthBays: number;
  },
): number {
  let d = 0;
  let pos = { aisle: order[0]?.aisle ?? 0, bay: 0 }; // 通路の入口（手前）から出発
  if (order.length > 0) d += order[0]!.bay * opt.bayWidthM;
  pos = { aisle: order[0]?.aisle ?? 0, bay: order[0]?.bay ?? 0 };
  for (let i = 1; i < order.length; i++) {
    const n = order[i]!;
    if (n.aisle === pos.aisle) d += Math.abs(n.bay - pos.bay) * opt.bayWidthM;
    else {
      // 通路をまたぐ: 現在の通路の端（手前か奥のうち近い方）まで行って、次の通路へ渡る
      const toFront = pos.bay;
      const toBack = opt.aisleLengthBays - pos.bay;
      const exit = Math.min(toFront, toBack);
      const exitBay = toFront <= toBack ? 0 : opt.aisleLengthBays;
      d +=
        exit * opt.bayWidthM +
        Math.abs(n.aisle - pos.aisle) * opt.aisleWidthM +
        Math.abs(n.bay - exitBay) * opt.bayWidthM;
    }
    pos = { aisle: n.aisle, bay: n.bay };
  }
  return Math.round(d * 10) / 10;
}

/** ゾーンごとに分け、ゾーン名の順に、それぞれ蛇行の順序と距離の目安を返す。 */
export function planPicking(
  lines: readonly PickLine[],
  options: RouteOptions = {},
): PickRoute[] {
  for (const l of lines) {
    if (
      !(l.qty > 0) ||
      !Number.isInteger(l.aisle) ||
      !Number.isInteger(l.bay) ||
      l.aisle < 0 ||
      l.bay < 0
    )
      throw new PickingError(`数量・通路・間口が不正です: ${l.sku}`);
  }
  const aisleWidthM = options.aisleWidthM ?? 3;
  const bayWidthM = options.bayWidthM ?? 1;
  if (!(aisleWidthM > 0) || !(bayWidthM > 0))
    throw new PickingError("通路の間隔・間口の幅は正の数");
  const zones = [...new Set(lines.map((l) => l.zone))].sort();
  return zones.map((zone) => {
    const inZone = lines.filter((l) => l.zone === zone);
    const order = sShapeOrder(inZone);
    const aisleLengthBays =
      options.aisleLengthBays ?? Math.max(...inZone.map((l) => l.bay));
    return {
      zone,
      order,
      distanceM: distance(order, { aisleWidthM, bayWidthM, aisleLengthBays }),
    };
  });
}

/** 同じ SKU と場所の行をまとめる（数量を合算）。 */
export function mergeLines(lines: readonly PickLine[]): PickLine[] {
  const map = new Map<string, PickLine>();
  for (const l of lines) {
    const k = [l.zone, l.aisle, l.bay, l.level ?? 0, l.sku].join("|");
    const cur = map.get(k);
    map.set(k, cur ? { ...cur, qty: cur.qty + l.qty } : { ...l });
  }
  return [...map.values()];
}
