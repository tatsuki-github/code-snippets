/**
 * フォルダを監視して、「書き込みが終わったファイル」ができたら通知する。
 * 単にファイルの作成イベントで処理すると、コピー中・ダウンロード中の半端なファイルを読んでしまう。そこで、サイズと更新日時が stableMs の間変わらなくなってから、まとめて渡す。
 * - 一時ファイル（*.tmp・*.part・*.crdownload・~$* など）は無視する。サブフォルダも監視する（recursive）。
 * - 受け取る処理（onReady）は 1 つずつ順番に呼ぶ（重ならない）。例外は onError に渡して監視は続ける。
 * - 起動時に、すでにあるファイルも処理する（initialScan）。close() で止める（実行中の処理が終わるのを待つ）。
 * fs.watch はプラットフォームごとの差があり、イベントの取りこぼしがありうる（巨大なフォルダ・ネットワークドライブ・Linux の inotify の上限）。確実に処理するなら、定期的な走査（fsScan）を併用する。
 */
import { watch, type FSWatcher } from 'node:fs';
import { lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { pathMatcher, scanAll } from './fsScan';

export type ReadyFile = { /** 監視フォルダからの相対パス（'/' 区切り）。 */ path: string; abs: string; size: number; mtimeMs: number };
export type WatchOptions = {
  /** 変化が止まったと見なすまでの時間（既定 1000 ミリ秒）。 */
  stableMs?: number;
  /** 状態を確かめる間隔（既定 200 ミリ秒）。 */
  pollMs?: number;
  /** 準備のできたファイルをまとめる時間（既定 200 ミリ秒）。 */
  debounceMs?: number;
  /** 無視するファイル（glob）。既定は一時ファイル・OS のメタデータ。指定すると置き換わる。 */
  ignore?: readonly string[];
  /** 指定すると、一致するファイルだけ。 */
  include?: readonly string[];
  /** サブフォルダも監視する（既定 true）。 */
  recursive?: boolean;
  /** 起動時にすでにあるファイルも通知する（既定 false）。 */
  initialScan?: boolean;
  /** 同時に追跡するファイルの数の上限（既定 10,000）。超えた分は捨てて onError に知らせる。 */
  maxPending?: number;
  onError?: (error: Error) => void;
};
export const DEFAULT_IGNORE: readonly string[] = ['*.tmp', '*.temp', '*.part', '*.crdownload', '*.download', '*.swp', '*.swx', '*~', '~$*', '.~lock.*#', '.#*', '.DS_Store', 'Thumbs.db', 'desktop.ini', '.fsplan-trash/**', '.fsplan-trash'];

type Sig = { size: number; mtimeMs: number };
/**
 * 「変化が止まったファイル」を見つける状態機械（時計とファイルの状態は外から渡す。単体でテストできる）。
 * touch: 変化のイベントを受けた / check: いまの状態を見て、安定したもの（ready）と、消えたもの（dropped）を返す。
 */
export class Settler {
  private pending = new Map<string, { sig?: string; since: number }>();
  overflow = 0;
  constructor(private readonly stableMs: number, private readonly maxPending = 10_000) {}
  touch(path: string): void {
    const p = this.pending.get(path);
    if (p) {
      p.sig = undefined; // 変化があったので、安定の判定をやり直す
      return;
    }
    if (this.pending.size >= this.maxPending) {
      this.overflow++;
      return;
    }
    this.pending.set(path, { since: 0 });
  }
  get size() {
    return this.pending.size;
  }
  /** 追跡中のファイルのパス。 */
  paths(): string[] {
    return [...this.pending.keys()];
  }
  check(now: number, statOf: (path: string) => Sig | null): { ready: { path: string; sig: Sig }[]; dropped: string[] } {
    const ready: { path: string; sig: Sig }[] = [];
    const dropped: string[] = [];
    for (const [path, p] of [...this.pending]) {
      const st = statOf(path);
      if (!st) {
        this.pending.delete(path); // 消えた・フォルダだった・読めない
        dropped.push(path);
        continue;
      }
      const sig = `${st.size}:${st.mtimeMs}`;
      if (sig !== p.sig) {
        p.sig = sig;
        p.since = now;
      } else if (now - p.since >= this.stableMs) {
        this.pending.delete(path);
        ready.push({ path, sig: st });
      }
    }
    return { ready, dropped };
  }
}

/** フォルダを監視する。書き込みが終わったファイルが onReady に（まとめて・順番に）渡る。 */
export function watchFolder(dir: string, onReady: (files: ReadyFile[]) => void | Promise<void>, options: WatchOptions = {}): { close: () => Promise<void>; pending: () => number; /** 追跡中のファイルも、実行中の処理もなくなるまで待つ。 */ idle: () => Promise<void> } {
  const stableMs = options.stableMs ?? 1000;
  const pollMs = options.pollMs ?? 200;
  const debounceMs = options.debounceMs ?? 200;
  const settler = new Settler(stableMs, options.maxPending);
  const ignore = pathMatcher(options.ignore ?? DEFAULT_IGNORE);
  const include = pathMatcher(options.include);
  const onError = options.onError ?? (() => {});
  let closed = false;
  let batch: ReadyFile[] = [];
  let flushTimer: NodeJS.Timeout | undefined;
  let chain: Promise<void> = Promise.resolve();
  let inflight = 0;
  let checking = false;
  const sigs = new Map<string, Sig>(); // 直近の状態（check の同期的な問い合わせ用）
  let reportedOverflow = 0;

  const wanted = (rel: string) => !(ignore?.(rel) ?? false) && (include ? include(rel) : true);
  const flush = () => {
    flushTimer = undefined;
    if (!batch.length) return;
    const files = batch.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    batch = [];
    inflight++;
    chain = chain.then(async () => {
      try {
        await onReady(files);
      } catch (e) {
        onError(e as Error);
      } finally {
        inflight--;
      }
    });
  };
  const watchers: FSWatcher[] = [];
  const touch = (rel: string) => {
    if (closed || !wanted(rel)) return;
    settler.touch(rel);
  };
  try {
    const w = watch(dir, { recursive: options.recursive !== false, persistent: true }, (_event, filename) => {
      if (filename) touch(String(filename).split('\\').join('/'));
    });
    w.on('error', (e) => onError(e));
    watchers.push(w);
  } catch (e) {
    throw new Error(`フォルダを監視できません: ${(e as Error).message}`);
  }

  const poll = async () => {
    if (checking || closed) return;
    checking = true;
    try {
      // 追跡中のファイルの状態を非同期に調べ、結果を同期の check に渡す
      const paths = settler.paths();
      await Promise.all(
        paths.map(async (p) => {
          try {
            const st = await lstat(join(dir, p));
            if (st.isFile()) sigs.set(p, { size: st.size, mtimeMs: st.mtimeMs });
            else sigs.delete(p);
          } catch {
            sigs.delete(p);
          }
        }),
      );
      if (closed) return;
      const { ready } = settler.check(Date.now(), (p) => sigs.get(p) ?? null);
      for (const r of ready) {
        sigs.delete(r.path);
        batch.push({ path: r.path, abs: join(dir, r.path), size: r.sig.size, mtimeMs: r.sig.mtimeMs });
      }
      if (ready.length && !flushTimer) flushTimer = setTimeout(flush, debounceMs);
      if (settler.overflow > reportedOverflow) {
        onError(new Error(`追跡するファイルが多すぎて、${settler.overflow - reportedOverflow} 件を取りこぼしました（maxPending を超えました）`));
        reportedOverflow = settler.overflow;
      }
    } finally {
      checking = false;
    }
  };
  const timer = setInterval(() => void poll(), pollMs);
  if (options.initialScan) {
    void scanAll(dir, { exclude: options.ignore ?? DEFAULT_IGNORE, include: options.include })
      .then((entries) => entries.forEach((e) => touch(e.path)))
      .catch((e: Error) => onError(e));
  }

  return {
    pending: () => settler.size,
    async idle() {
      for (;;) {
        await chain;
        if (settler.size === 0 && !batch.length && !flushTimer && inflight === 0) return;
        await new Promise((r) => setTimeout(r, pollMs));
      }
    },
    async close() {
      if (closed) return;
      closed = true;
      clearInterval(timer);
      clearTimeout(flushTimer);
      for (const w of watchers) w.close();
      batch = [];
      await chain; // 実行中の処理が終わるのを待つ
    },
  };
}
