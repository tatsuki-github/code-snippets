// テスト用の時計とタイマー。グローバルを書き換えず、時計を受け取る作りのコードに渡して使う。
// - now() は tick() で進めたときだけ進む（実時間に依存しない）
// - setTimeout / setInterval は予定時刻・登録順に実行し、実行中に登録したタイマーも同じ tick の範囲内なら実行する
// - tickAsync は各タイマーの間で Promise の続き（マイクロタスク）を流すので、async の処理も順に進む

export interface Clock {
  now(): number;
  setTimeout(fn: () => void, ms: number): number;
  clearTimeout(id: number): void;
  setInterval(fn: () => void, ms: number): number;
  clearInterval(id: number): void;
}

type Timer = {
  id: number;
  at: number;
  seq: number;
  fn: () => void;
  every: number | null;
};

export class FakeClockError extends Error {}

export class FakeClock implements Clock {
  #now: number;
  #timers = new Map<number, Timer>();
  #nextId = 1;
  #seq = 0;
  /** 1 回の runAll / tick で実行できるタイマーの上限（無限に再登録するコードで止まらないように） */
  readonly loopLimit: number;

  constructor(start: number | Date = 0, opts: { loopLimit?: number } = {}) {
    this.#now = typeof start === 'number' ? start : start.getTime();
    this.loopLimit = opts.loopLimit ?? 10_000;
  }

  now() {
    return this.#now;
  }
  date() {
    return new Date(this.#now);
  }
  /** 待っているタイマーの数 */
  get pending() {
    return this.#timers.size;
  }

  setTimeout(fn: () => void, ms = 0) {
    return this.#add(fn, ms, null);
  }
  setInterval(fn: () => void, ms: number) {
    if (!(ms > 0)) throw new FakeClockError('setInterval の間隔は 0 より大きくする');
    return this.#add(fn, ms, ms);
  }
  clearTimeout(id: number) {
    this.#timers.delete(id);
  }
  clearInterval(id: number) {
    this.#timers.delete(id);
  }

  #add(fn: () => void, ms: number, every: number | null) {
    const id = this.#nextId++;
    const delay = Number.isFinite(ms) && ms > 0 ? Math.floor(ms) : 0;
    this.#timers.set(id, {
      id,
      at: this.#now + delay,
      seq: this.#seq++,
      fn,
      every,
    });
    return id;
  }

  #next(limit: number): Timer | undefined {
    let best: Timer | undefined;
    for (const t of this.#timers.values()) {
      if (t.at > limit) continue;
      if (!best || t.at < best.at || (t.at === best.at && t.seq < best.seq)) best = t;
    }
    return best;
  }

  #fire(t: Timer) {
    this.#now = t.at;
    if (t.every === null) this.#timers.delete(t.id);
    else {
      t.at += t.every;
      t.seq = this.#seq++;
    }
    t.fn();
  }

  /** ms だけ進め、その間に予定時刻が来たタイマーを実行する。実行した数を返す。 */
  tick(ms: number) {
    if (!(ms >= 0)) throw new FakeClockError('tick には 0 以上を渡す');
    const end = this.#now + ms;
    let n = 0;
    for (let t = this.#next(end); t; t = this.#next(end)) {
      if (++n > this.loopLimit) throw new FakeClockError(`タイマーが ${this.loopLimit} 回を超えた（setInterval の止め忘れ・無限の再登録の可能性）`);
      this.#fire(t);
    }
    this.#now = end;
    return n;
  }

  /** tick と同じだが、各タイマーの前後で Promise の続きを流す（await を挟む処理向け） */
  async tickAsync(ms: number) {
    if (!(ms >= 0)) throw new FakeClockError('tick には 0 以上を渡す');
    const end = this.#now + ms;
    let n = 0;
    await flushMicrotasks();
    for (let t = this.#next(end); t; t = this.#next(end)) {
      if (++n > this.loopLimit) throw new FakeClockError(`タイマーが ${this.loopLimit} 回を超えた（setInterval の止め忘れ・無限の再登録の可能性）`);
      this.#fire(t);
      await flushMicrotasks();
    }
    this.#now = end;
    return n;
  }

  /** 次のタイマーの時刻まで進めて 1 つ実行する。無ければ false */
  next() {
    const t = this.#next(Infinity);
    if (!t) return false;
    this.#fire(t);
    return true;
  }

  /** 1 回きりのタイマーが無くなるまで実行する（setInterval だけ残ったら止まる） */
  runAll() {
    let n = 0;
    for (;;) {
      const t = this.#next(Infinity);
      if (!t) return n;
      if (t.every !== null && [...this.#timers.values()].every((x) => x.every !== null)) return n;
      if (++n > this.loopLimit) throw new FakeClockError(`タイマーが ${this.loopLimit} 回を超えた（無限の再登録の可能性）`);
      this.#fire(t);
    }
  }

  /** 時刻だけ変える（タイマーは実行しない。システム時刻の変更を模す） */
  setSystemTime(t: number | Date) {
    this.#now = typeof t === 'number' ? t : t.getTime();
  }
}

/** 溜まっている Promise の続きを流す（setImmediate / MessageChannel が無い環境でも動くように Promise を何段か待つ） */
export async function flushMicrotasks(rounds = 20) {
  for (let i = 0; i < rounds; i++) await Promise.resolve();
}

/** 本物のタイマーを Clock として包む（本番コードに渡す既定値） */
export const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms) as unknown as number,
  clearTimeout: (id) => globalThis.clearTimeout(id as never),
  setInterval: (fn, ms) => globalThis.setInterval(fn, ms) as unknown as number,
  clearInterval: (id) => globalThis.clearInterval(id as never),
};

/** Clock を使って ms 待つ（テストでは FakeClock.tickAsync で進める） */
export const sleep = (clock: Clock, ms: number) => new Promise<void>((resolve) => clock.setTimeout(resolve, ms));
