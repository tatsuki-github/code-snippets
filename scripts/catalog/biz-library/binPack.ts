/**
 * 積載計画（荷物を車両に振り分ける）。重量と容積の 2 つの制約を同時に守り、車両の台数と費用を小さくする。
 * - 大きい荷物から順に、入る車両へ入れる（First Fit Decreasing）。大きさは「最大の車両に対する重量と容積の割合の大きいほう」
 * - 同時に積めない組み合わせ（食品と洗剤、危険物と他の荷物）は noMix で指定
 * - 振り分けたあと、各車両を「その荷物が入る最も安い車両」に小さくする（4t に積んだが 2t で足りる、など）
 * 厳密な最適解ではない（ビンパッキングは難しい問題）。FFD は最適の 11/9 倍以内の台数に収まることが知られている。結果は入力の順に左右されない。
 * 重量・容積は整数（kg・リットル）、費用は円。
 */
export type Item = { id: string; weight: number; volume: number; /** 同じグループだけ同じ車両に積める（省略なら制限なし） */ group?: string; /** この ID のグループとは同じ車両に積めない */ noMixWith?: readonly string[] };
export type Vehicle = { type: string; maxWeight: number; maxVolume: number; cost: number };
export type Load = { vehicle: Vehicle; items: Item[]; weight: number; volume: number; /** 重量と容積のうち高いほうの積載率（0〜1） */ utilization: number };
export type Plan = { loads: Load[]; unplaced: { item: Item; reason: 'too_heavy' | 'too_large' | 'invalid' }[]; cost: number };

function check(items: readonly Item[], vehicles: readonly Vehicle[]): void {
  if (vehicles.length === 0) throw new RangeError('vehicles must not be empty');
  for (const v of vehicles) for (const n of [v.maxWeight, v.maxVolume]) if (!Number.isSafeInteger(n) || n <= 0) throw new RangeError(`vehicle capacity must be a positive integer: ${v.type}`);
  for (const v of vehicles) if (!Number.isSafeInteger(v.cost) || v.cost < 0) throw new RangeError(`vehicle cost must be a non-negative integer: ${v.type}`);
  const ids = new Set<string>();
  for (const it of items) {
    if (ids.has(it.id)) throw new RangeError(`duplicate item id: ${it.id}`);
    ids.add(it.id);
  }
  const types = new Set<string>();
  for (const v of vehicles) { if (types.has(v.type)) throw new RangeError(`duplicate vehicle type: ${v.type}`); types.add(v.type); }
}
const conflicts = (a: Item, b: Item) =>
  (a.group !== undefined && b.group !== undefined && a.group !== b.group && (a.noMixWith?.includes(b.group) || b.noMixWith?.includes(a.group) || false))
  || (a.noMixWith?.includes(b.group ?? '\0') ?? false) || (b.noMixWith?.includes(a.group ?? '\0') ?? false);

export function planLoad(items: readonly Item[], vehicles: readonly Vehicle[]): Plan {
  check(items, vehicles);
  const maxW = Math.max(...vehicles.map((v) => v.maxWeight));
  const maxV = Math.max(...vehicles.map((v) => v.maxVolume));
  const unplaced: Plan['unplaced'] = [];
  const todo: Item[] = [];
  for (const it of items) {
    if (!Number.isSafeInteger(it.weight) || !Number.isSafeInteger(it.volume) || it.weight < 0 || it.volume < 0) unplaced.push({ item: it, reason: 'invalid' });
    else if (it.weight > maxW) unplaced.push({ item: it, reason: 'too_heavy' });
    else if (it.volume > maxV || !fitsSomeVehicle(vehicles, it.weight, it.volume)) unplaced.push({ item: it, reason: 'too_large' });
    else todo.push(it);
  }
  const size = (it: Item) => Math.max(it.weight / maxW, it.volume / maxV);
  todo.sort((a, b) => size(b) - size(a) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const bins: { items: Item[]; weight: number; volume: number }[] = [];
  for (const it of todo) {
    // 1 台の車両で入る範囲（最大の重量・容積の車両）で詰める。後で車両を小さくする
    const bin = bins.find((b) => b.weight + it.weight <= maxW && b.volume + it.volume <= maxV && fitsSomeVehicle(vehicles, b.weight + it.weight, b.volume + it.volume) && b.items.every((x) => !conflicts(x, it)));
    if (bin) { bin.items.push(it); bin.weight += it.weight; bin.volume += it.volume; } else bins.push({ items: [it], weight: it.weight, volume: it.volume });
  }
  const loads = bins.map((b): Load => {
    const candidates = vehicles.filter((v) => b.weight <= v.maxWeight && b.volume <= v.maxVolume);
    const v = candidates.reduce((m, c) => (c.cost < m.cost || (c.cost === m.cost && c.maxWeight * c.maxVolume < m.maxWeight * m.maxVolume) || (c.cost === m.cost && c.maxWeight * c.maxVolume === m.maxWeight * m.maxVolume && c.type < m.type) ? c : m));
    return { vehicle: v, items: b.items, weight: b.weight, volume: b.volume, utilization: Math.max(b.weight / v.maxWeight, b.volume / v.maxVolume) };
  });
  return { loads, unplaced, cost: loads.reduce((s, l) => s + l.vehicle.cost, 0) };
}
/** 重量と容積の両方を満たす車両が 1 台でもあるか（最大の重量の車両と最大の容積の車両が別のとき、両方を満たす車両は無い場合がある）。 */
const fitsSomeVehicle = (vehicles: readonly Vehicle[], w: number, v: number) => vehicles.some((x) => w <= x.maxWeight && v <= x.maxVolume);
