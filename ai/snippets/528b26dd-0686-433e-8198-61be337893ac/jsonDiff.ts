// JSON の差分（RFC 6902 JSON Patch の生成と適用）・JSON Pointer（RFC 6901）・深い比較。

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type PatchOp =
  | { op: 'add'; path: string; value: Json }
  | { op: 'remove'; path: string }
  | { op: 'replace'; path: string; value: Json }
  | { op: 'move'; from: string; path: string }
  | { op: 'copy'; from: string; path: string }
  | { op: 'test'; path: string; value: Json };

export class PatchError extends Error {
  constructor(message: string, readonly opIndex?: number) {
    super(opIndex === undefined ? message : `操作 ${opIndex}: ${message}`);
    this.name = 'PatchError';
  }
}

const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
const isObj = (v: unknown): v is { [k: string]: Json } => typeof v === 'object' && v !== null && !Array.isArray(v);
/** `__proto__` というキーでも、プロトタイプを書き換えずに自分のプロパティとして設定する。 */
const setKey = (o: { [k: string]: Json }, k: string, v: Json): void => {
  Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
};

export const escapePointerToken = (t: string): string => t.replace(/~/g, '~0').replace(/\//g, '~1');
export const parsePointer = (pointer: string): string[] => {
  if (pointer === '') return [];
  if (pointer[0] !== '/') throw new PatchError(`JSON Pointer は / で始めてください: ${JSON.stringify(pointer)}`);
  return pointer.slice(1).split('/').map((t) => {
    if (/~(?![01])/.test(t)) throw new PatchError(`~ のあとは 0 か 1 だけです: ${JSON.stringify(pointer)}`);
    return t.replace(/~1/g, '/').replace(/~0/g, '~');
  });
};
const ARRAY_INDEX = /^(0|[1-9][0-9]*)$/;

/** JSON の値としての深い等価（キーの順序は無視。1 と 1.0 は同じ、配列の順序は区別する）。 */
export const jsonEqual = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => jsonEqual(x, b[i]));
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  return ka.length === kb.length && ka.every((k) => own(b as object, k) && jsonEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
};

/** JSON Pointer で値を取り出す。なければ undefined。 */
export const getByPointer = (doc: Json, pointer: string): Json | undefined => {
  let cur: Json | undefined = doc;
  for (const t of parsePointer(pointer)) {
    if (Array.isArray(cur)) cur = ARRAY_INDEX.test(t) ? cur[Number(t)] : undefined;
    else if (isObj(cur) && own(cur, t)) cur = cur[t];
    else return undefined;
    if (cur === undefined) return undefined;
  }
  return cur;
};

// ---------------------------------------------------------------- 差分の生成
export interface DiffOptions {
  /** 配列の比べ方。'index'（同じ位置どうし）か 'lcs'（共通の並びを保って、挿入・削除だけにする）。既定 'lcs'。 */
  arrays?: 'index' | 'lcs';
  /** LCS を使う配列の長さの上限（これを超えると index 方式）。計算量が長さの積になるため。 */
  maxLcsCells?: number;
}
/** a を b にするための JSON Patch（add / remove / replace）。適用すると必ず b と等しくなる。 */
export const diffJson = (a: Json, b: Json, options: DiffOptions = {}): PatchOp[] => {
  const ops: PatchOp[] = [];
  const mode = options.arrays ?? 'lcs';
  const maxCells = options.maxLcsCells ?? 4_000_000;
  const walk = (x: Json, y: Json, path: string): void => {
    if (jsonEqual(x, y)) return;
    if (Array.isArray(x) && Array.isArray(y)) return walkArray(x, y, path);
    if (isObj(x) && isObj(y)) {
      for (const k of Object.keys(x)) if (!own(y, k)) ops.push({ op: 'remove', path: `${path}/${escapePointerToken(k)}` });
      for (const k of Object.keys(y)) {
        const p = `${path}/${escapePointerToken(k)}`;
        if (!own(x, k)) ops.push({ op: 'add', path: p, value: y[k]! });
        else walk(x[k]!, y[k]!, p);
      }
      return;
    }
    ops.push({ op: 'replace', path, value: y });
  };
  const walkArray = (x: Json[], y: Json[], path: string): void => {
    if (mode === 'lcs' && x.length * y.length <= maxCells) {
      // 先頭・末尾の同じ部分を除いてから、最長共通部分列で挿入・削除を求める
      let s = 0;
      while (s < x.length && s < y.length && jsonEqual(x[s], y[s])) s++;
      let ex = x.length;
      let ey = y.length;
      while (ex > s && ey > s && jsonEqual(x[ex - 1], y[ey - 1])) {
        ex--;
        ey--;
      }
      const m = ex - s;
      const n = ey - s;
      const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
      for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) dp[i]![j] = jsonEqual(x[s + i], y[s + j]) ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
      // 位置 pos（適用後の現在の配列での位置）を追いながら操作を並べる
      let i = 0;
      let j = 0;
      let pos = s;
      while (i < m || j < n) {
        if (i < m && j < n && jsonEqual(x[s + i], y[s + j])) {
          i++;
          j++;
          pos++;
        } else if (j < n && (i === m || dp[i]![j + 1]! >= dp[i + 1]![j]!)) {
          ops.push({ op: 'add', path: `${path}/${pos}`, value: y[s + j]! });
          j++;
          pos++;
        } else {
          ops.push({ op: 'remove', path: `${path}/${pos}` });
          i++;
        }
      }
      return;
    }
    const common = Math.min(x.length, y.length);
    for (let i = 0; i < common; i++) walk(x[i]!, y[i]!, `${path}/${i}`);
    for (let i = x.length - 1; i >= common; i--) ops.push({ op: 'remove', path: `${path}/${i}` }); // 後ろから消すと位置がずれない
    for (let i = common; i < y.length; i++) ops.push({ op: 'add', path: `${path}/-`, value: y[i]! });
  };
  walk(a, b, '');
  return ops;
};

// ---------------------------------------------------------------- 差分の適用
const clone = <T extends Json>(v: T): T => structuredClone(v);
/**
 * JSON Patch を適用する。どれか 1 つでも失敗したら何も変更せず PatchError（元の doc は変更しない）。
 * 戻り値は新しい文書。`__proto__` などのキーでもプロトタイプは汚染されない。
 */
export const applyPatch = (doc: Json, ops: PatchOp[]): Json => {
  if (!Array.isArray(ops)) throw new PatchError('パッチは配列で渡してください');
  let root: Json = clone(doc);
  const locate = (pointer: string, i: number): { parent: Json | undefined; key: string } => {
    const tokens = parsePointer(pointer);
    if (tokens.length === 0) return { parent: undefined, key: '' };
    let cur: Json = root;
    for (const t of tokens.slice(0, -1)) {
      if (Array.isArray(cur)) {
        if (!ARRAY_INDEX.test(t) || Number(t) >= cur.length) throw new PatchError(`パスが見つかりません: ${pointer}`, i);
        cur = cur[Number(t)]!;
      } else if (isObj(cur) && own(cur, t)) cur = cur[t]!;
      else throw new PatchError(`パスが見つかりません: ${pointer}`, i);
    }
    return { parent: cur, key: tokens[tokens.length - 1]! };
  };
  const read = (pointer: string, i: number): Json => {
    const v = getByPointer(root, pointer);
    if (v === undefined) throw new PatchError(`パスが見つかりません: ${pointer}`, i);
    return v;
  };
  const insert = (pointer: string, value: Json, i: number): void => {
    const { parent, key } = locate(pointer, i);
    if (parent === undefined) {
      root = clone(value);
      return;
    }
    if (Array.isArray(parent)) {
      if (key === '-') parent.push(clone(value));
      else {
        if (!ARRAY_INDEX.test(key) || Number(key) > parent.length) throw new PatchError(`配列の位置が正しくありません: ${pointer}`, i);
        parent.splice(Number(key), 0, clone(value));
      }
    } else if (isObj(parent)) setKey(parent, key, clone(value));
    else throw new PatchError(`値の中には追加できません: ${pointer}`, i);
  };
  const remove = (pointer: string, i: number): Json => {
    const { parent, key } = locate(pointer, i);
    if (parent === undefined) throw new PatchError('文書全体は削除できません', i);
    if (Array.isArray(parent)) {
      if (!ARRAY_INDEX.test(key) || Number(key) >= parent.length) throw new PatchError(`パスが見つかりません: ${pointer}`, i);
      return parent.splice(Number(key), 1)[0]!;
    }
    if (isObj(parent) && own(parent, key)) {
      const v = parent[key]!;
      delete parent[key];
      return v;
    }
    throw new PatchError(`パスが見つかりません: ${pointer}`, i);
  };
  const work = (): void => {
    ops.forEach((op, i) => {
      if (op === null || typeof op !== 'object' || typeof (op as { path?: unknown }).path !== 'string') throw new PatchError('path が文字列ではありません', i);
      switch (op.op) {
        case 'add':
          if (!('value' in op)) throw new PatchError('value がありません', i);
          return insert(op.path, op.value, i);
        case 'remove':
          remove(op.path, i);
          return;
        case 'replace': {
          if (!('value' in op)) throw new PatchError('value がありません', i);
          read(op.path, i);
          if (op.path === '') root = clone(op.value);
          else {
            const { parent, key } = locate(op.path, i);
            if (Array.isArray(parent)) parent[Number(key)] = clone(op.value);
            else setKey(parent as { [k: string]: Json }, key, clone(op.value));
          }
          return;
        }
        case 'move': {
          if (typeof op.from !== 'string') throw new PatchError('from が文字列ではありません', i);
          if (op.from === op.path) {
            read(op.from, i);
            return;
          }
          if (op.path.startsWith(op.from + '/')) throw new PatchError('自分の中身へは移動できません', i);
          read(op.from, i);
          insert(op.path, remove(op.from, i), i);
          return;
        }
        case 'copy':
          if (typeof op.from !== 'string') throw new PatchError('from が文字列ではありません', i);
          return insert(op.path, read(op.from, i), i);
        case 'test':
          if (!('value' in op)) throw new PatchError('value がありません', i);
          if (!jsonEqual(read(op.path, i), op.value)) throw new PatchError(`test が一致しません: ${op.path}`, i);
          return;
        default:
          throw new PatchError(`未知の操作です: ${String((op as { op: unknown }).op)}`, i);
      }
    });
  };
  work(); // root はコピーなので、失敗しても呼び出し側の doc は変わらない
  return root;
};
