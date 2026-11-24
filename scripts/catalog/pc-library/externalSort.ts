/**
 * 外部ソート: メモリに乗らない巨大なファイル（NDJSON・CSV・ログの行）を、一時ファイルを使って並べ替える。
 *
 * - 入力を maxRecordsInMemory 件ずつ読んでメモリ上で並べ替え、一時ファイル（ラン）に書く。最後に k-way マージ（ヒープ）で 1 本にする
 * - 安定ソート（同じキーの行は入力順のまま）。unique: true で同じキーの重複を 1 行にする（最初の行を残す）
 * - 比較はキー関数（文字列・数値・その配列）で行う。文字列は既定でコードポイント順（ロケール順にしたいときは compare を渡す）
 * - 行は改行で区切られた文字列として扱う（NDJSON なら parse を渡してオブジェクトでキーを取る）。一時ファイルは終了時・失敗時に必ず消す
 */

import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

export type SortKey = string | number | (string | number)[];

export function compareKeys(a: SortKey, b: SortKey): number {
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const c = compareKeys(a[i]!, b[i]!);
      if (c) return c;
    }
    return a.length - b.length;
  }
  if (typeof a === 'number' && typeof b === 'number') return a < b ? -1 : a > b ? 1 : 0;
  // 数値と文字列が混ざったら数値を先に
  if (typeof a === 'number') return -1;
  if (typeof b === 'number') return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

export interface ExternalSortOptions<T> {
  /** 行からキーを作る */
  key: (record: T, line: string) => SortKey;
  /** 行を解釈する（既定は行の文字列そのもの） */
  parse?: (line: string) => T;
  compare?: (a: SortKey, b: SortKey) => number;
  descending?: boolean;
  unique?: boolean;
  maxRecordsInMemory?: number;
  /** 最初の行を見出しとして並べ替えずに先頭へ残す（CSV 用） */
  header?: boolean;
  tmpDir?: string;
}

/**
 * ファイルを 1 行ずつ読む。readline の非同期イテレーターは、複数のファイルから交互に少しずつ読むと
 * 「readline was closed」で失敗することがあるので、ストリームのチャンクを自分で行に分ける（CRLF も可）
 */
async function* readLines(path: string): AsyncGenerator<string> {
  let rest = '';
  for await (const chunk of createReadStream(path, { encoding: 'utf8' }) as AsyncIterable<string>) {
    const parts = (rest + chunk).split('\n');
    rest = parts.pop()!;
    for (const line of parts) yield line.endsWith('\r') ? line.slice(0, -1) : line;
  }
  if (rest) yield rest.endsWith('\r') ? rest.slice(0, -1) : rest;
}

async function writeLines(path: string, lines: Iterable<string>) {
  const ws = createWriteStream(path, { encoding: 'utf8' });
  for (const l of lines) if (!ws.write(`${l}\n`)) await once(ws, 'drain');
  ws.end();
  await once(ws, 'finish');
}

/** 小さなヒープ（k-way マージ用） */
class Heap<T> {
  private a: T[] = [];
  constructor(private less: (x: T, y: T) => boolean) {}
  get size() {
    return this.a.length;
  }
  push(x: T) {
    const a = this.a;
    a.push(x);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(a[i]!, a[p]!)) break;
      [a[i], a[p]] = [a[p]!, a[i]!];
      i = p;
    }
  }
  pop(): T | undefined {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length && last !== undefined) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.less(a[l]!, a[m]!)) m = l;
        if (r < a.length && this.less(a[r]!, a[m]!)) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m]!, a[i]!];
        i = m;
      }
    }
    return top;
  }
}

/** ファイルを並べ替えて output に書く。返り値は件数とランの数 */
export async function externalSort<T = string>(input: string, output: string, opts: ExternalSortOptions<T>): Promise<{ records: number; written: number; runs: number }> {
  const { key, parse = (l: string) => l as unknown as T, descending = false, unique = false, maxRecordsInMemory = 100_000, header = false } = opts;
  const cmp0 = opts.compare ?? compareKeys;
  const cmp = descending ? (a: SortKey, b: SortKey) => -cmp0(a, b) : cmp0;
  const dir = await mkdtemp(join(opts.tmpDir ?? tmpdir(), 'extsort-'));
  try {
    const runs: string[] = [];
    let buf: { k: SortKey; seq: number; line: string }[] = [];
    let seq = 0;
    let headerLine: string | null = null;
    const flush = async () => {
      if (!buf.length) return;
      buf.sort((x, y) => cmp(x.k, y.k) || x.seq - y.seq); // seq で安定にする
      const path = join(dir, `run-${runs.length}.ndjson`);
      // ランにはキーと順番も保存して、マージで計算し直さない
      await writeLines(path, buf.map((r) => JSON.stringify([r.k, r.seq, r.line])));
      runs.push(path);
      buf = [];
    };
    for await (const line of readLines(input)) {
      if (header && headerLine === null) {
        headerLine = line;
        continue;
      }
      if (line === '') continue;
      buf.push({ k: key(parse(line), line), seq: seq++, line });
      if (buf.length >= maxRecordsInMemory) await flush();
    }
    await flush();

    // k-way マージ
    type Item = { k: SortKey; seq: number; line: string; src: AsyncGenerator<string> };
    const heap = new Heap<Item>((x, y) => {
      const c = cmp(x.k, y.k);
      return c < 0 || (c === 0 && x.seq < y.seq);
    });
    const next = async (src: AsyncGenerator<string>) => {
      const r = await src.next();
      if (!r.done) {
        const [k, s, line] = JSON.parse(r.value) as [SortKey, number, string];
        heap.push({ k, seq: s, line, src });
      }
    };
    for (const p of runs) await next(readLines(p));
    const ws = createWriteStream(output, { encoding: 'utf8' });
    let written = 0;
    let lastKey: SortKey | undefined;
    if (headerLine !== null && !ws.write(`${headerLine}\n`)) await once(ws, 'drain');
    while (heap.size) {
      const it = heap.pop()!;
      if (!unique || lastKey === undefined || cmp(lastKey, it.k) !== 0) {
        if (!ws.write(`${it.line}\n`)) await once(ws, 'drain');
        written++;
      }
      lastKey = it.k;
      await next(it.src);
    }
    ws.end();
    await once(ws, 'finish');
    return { records: seq, written, runs: runs.length };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
