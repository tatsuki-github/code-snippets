/**
 * array — 配列操作ユーティリティ
 *
 * 外部ライブラリ不要の純粋関数集。
 * すべて型安全（ジェネリクス使用）で副作用なし。
 *
 * 収録関数:
 * - groupBy       : キーでグループ化
 * - chunk         : 配列を固定サイズに分割
 * - unique        : 重複排除
 * - uniqueBy      : キー関数で重複排除
 * - flatMap       : ネストを1段展開しながら変換（標準メソッドのラッパー）
 * - zip           : 2つの配列を対にする
 * - range         : 連続する整数の配列を生成
 * - sum           : 数値配列の合計
 * - minBy / maxBy : キー関数で最小/最大の要素を取得
 * - partition     : 条件で2分割
 * - shuffle       : Fisher-Yates シャッフル（非破壊）
 * - take          : 先頭 N 件を取得
 * - drop          : 先頭 N 件をスキップ
 * - last          : 末尾要素を取得
 * - first         : 先頭要素を取得
 * - intersection  : 積集合
 * - difference    : 差集合
 * - compact       : null/undefined を除去
 * - countBy       : キーでカウント
 */

// ================================================================
// グループ化・集計
// ================================================================

/**
 * 配列をキー関数でグループ化する
 *
 * @example
 * const users = [{ name: "Alice", role: "admin" }, { name: "Bob", role: "user" }];
 * groupBy(users, u => u.role);
 * // { admin: [{ name: "Alice", ... }], user: [{ name: "Bob", ... }] }
 */
export function groupBy<T, K extends string | number>(
  arr: readonly T[],
  keyFn: (item: T) => K,
): Record<K, T[]> {
  return arr.reduce((acc, item) => {
    const key = keyFn(item);
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {} as Record<K, T[]>);
}

/**
 * キーごとに要素数をカウントする
 *
 * @example
 * countBy(["a", "b", "a", "c", "a"], x => x); // { a: 3, b: 1, c: 1 }
 */
export function countBy<T, K extends string | number>(
  arr: readonly T[],
  keyFn: (item: T) => K,
): Record<K, number> {
  return arr.reduce((acc, item) => {
    const key = keyFn(item);
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {} as Record<K, number>);
}

// ================================================================
// 分割・スライス
// ================================================================

/**
 * 配列を size ごとのチャンクに分割する
 *
 * @example
 * chunk([1, 2, 3, 4, 5], 2); // [[1, 2], [3, 4], [5]]
 */
export function chunk<T>(arr: readonly T[], size: number): T[][] {
  if (size <= 0) throw new RangeError("chunk size は 1 以上が必要です");
  const result: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    result.push(arr.slice(i, i + size) as T[]);
  }
  return result;
}

/**
 * 先頭 n 件を取得する
 *
 * @example
 * take([1, 2, 3, 4, 5], 3); // [1, 2, 3]
 */
export function take<T>(arr: readonly T[], n: number): T[] {
  return arr.slice(0, Math.max(0, n));
}

/**
 * 先頭 n 件をスキップして残りを返す
 *
 * @example
 * drop([1, 2, 3, 4, 5], 2); // [3, 4, 5]
 */
export function drop<T>(arr: readonly T[], n: number): T[] {
  return arr.slice(Math.max(0, n));
}

/**
 * 条件を満たす要素と満たさない要素に分割する（[trueList, falseList]）
 *
 * @example
 * const [admins, users] = partition(members, m => m.role === "admin");
 */
export function partition<T>(
  arr: readonly T[],
  predicate: (item: T) => boolean,
): [T[], T[]] {
  const truthy: T[]  = [];
  const falsy:  T[]  = [];
  for (const item of arr) {
    (predicate(item) ? truthy : falsy).push(item);
  }
  return [truthy, falsy];
}

// ================================================================
// 重複排除・集合演算
// ================================================================

/**
 * プリミティブ値の重複を排除する
 *
 * @example
 * unique([1, 2, 2, 3, 3]); // [1, 2, 3]
 */
export function unique<T>(arr: readonly T[]): T[] {
  return [...new Set(arr)];
}

/**
 * キー関数で重複を排除する（最初に現れた要素を残す）
 *
 * @example
 * uniqueBy(users, u => u.id); // id が重複する場合、最初の要素を残す
 */
export function uniqueBy<T, K>(arr: readonly T[], keyFn: (item: T) => K): T[] {
  const seen = new Set<K>();
  return arr.filter(item => {
    const key = keyFn(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * 2つの配列の積集合（両方に含まれる要素）
 *
 * @example
 * intersection([1, 2, 3], [2, 3, 4]); // [2, 3]
 */
export function intersection<T>(a: readonly T[], b: readonly T[]): T[] {
  const setB = new Set(b);
  return a.filter(x => setB.has(x));
}

/**
 * a から b を引いた差集合（a にあって b にない要素）
 *
 * @example
 * difference([1, 2, 3], [2, 3]); // [1]
 */
export function difference<T>(a: readonly T[], b: readonly T[]): T[] {
  const setB = new Set(b);
  return a.filter(x => !setB.has(x));
}

/**
 * null / undefined を除去する（型から null/undefined も取り除く）
 *
 * @example
 * compact([1, null, 2, undefined, 3]); // [1, 2, 3]  型: number[]
 */
export function compact<T>(arr: readonly (T | null | undefined)[]): T[] {
  return arr.filter((x): x is T => x != null);
}

// ================================================================
// 数値・最大最小
// ================================================================

/**
 * 数値配列の合計を返す
 *
 * @example
 * sum([1, 2, 3, 4]); // 10
 */
export function sum(arr: readonly number[]): number {
  return arr.reduce((acc, n) => acc + n, 0);
}

/**
 * キー関数で最小値を持つ要素を返す（配列が空なら undefined）
 *
 * @example
 * minBy(users, u => u.age); // 最年少のユーザー
 */
export function minBy<T>(arr: readonly T[], keyFn: (item: T) => number): T | undefined {
  if (arr.length === 0) return undefined;
  return arr.reduce((min, item) => keyFn(item) < keyFn(min) ? item : min);
}

/**
 * キー関数で最大値を持つ要素を返す（配列が空なら undefined）
 *
 * @example
 * maxBy(products, p => p.price); // 最高額の商品
 */
export function maxBy<T>(arr: readonly T[], keyFn: (item: T) => number): T | undefined {
  if (arr.length === 0) return undefined;
  return arr.reduce((max, item) => keyFn(item) > keyFn(max) ? item : max);
}

// ================================================================
// 生成・変換
// ================================================================

/**
 * 連続する整数の配列を生成する（Python の range() 相当）
 *
 * @example
 * range(5);       // [0, 1, 2, 3, 4]
 * range(1, 6);    // [1, 2, 3, 4, 5]
 * range(0, 10, 2); // [0, 2, 4, 6, 8]
 */
export function range(startOrEnd: number, end?: number, step = 1): number[] {
  const start = end === undefined ? 0 : startOrEnd;
  const stop  = end === undefined ? startOrEnd : end;
  const result: number[] = [];
  for (let i = start; step > 0 ? i < stop : i > stop; i += step) {
    result.push(i);
  }
  return result;
}

/**
 * 2つの配列を対にした配列を返す（短い方の長さに合わせる）
 *
 * @example
 * zip([1, 2, 3], ["a", "b", "c"]); // [[1, "a"], [2, "b"], [3, "c"]]
 */
export function zip<A, B>(a: readonly A[], b: readonly B[]): [A, B][] {
  const length = Math.min(a.length, b.length);
  return Array.from({ length }, (_, i) => [a[i], b[i]]);
}

/**
 * Fisher-Yates アルゴリズムでシャッフルした新しい配列を返す（非破壊）
 *
 * @example
 * shuffle([1, 2, 3, 4, 5]); // [3, 1, 5, 2, 4] など
 */
export function shuffle<T>(arr: readonly T[]): T[] {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// ================================================================
// アクセサ
// ================================================================

/**
 * 先頭要素を返す（空なら undefined）
 *
 * @example
 * first([1, 2, 3]); // 1
 * first([]);        // undefined
 */
export function first<T>(arr: readonly T[]): T | undefined {
  return arr[0];
}

/**
 * 末尾要素を返す（空なら undefined）
 *
 * @example
 * last([1, 2, 3]); // 3
 * last([]);        // undefined
 */
export function last<T>(arr: readonly T[]): T | undefined {
  return arr[arr.length - 1];
}
