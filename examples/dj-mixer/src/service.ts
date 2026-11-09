import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { camelotStr, mixScore, orderSet, toCamelot, type Track } from './lib/harmonicMix';
import { parseCsvObjects } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'dj' };
type Row = Record<string, any>;
export const MAX_IMPORT_ROWS = 5000;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const track = (id: number) => { const r = db.prepare('SELECT * FROM tracks WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '曲が見つかりません'); return r; };
  const view = (r: Row) => ({ id: r.id, title: r.title, artist: r.artist, bpm: r.bpm, key: r.camelot, energy: r.energy, durationSec: r.duration_sec });
  const mt = (r: Row): Track => ({ id: String(r.id), bpm: r.bpm, key: r.camelot, ...(r.energy === null ? {} : { energy: r.energy }) });
  const parseTrack = (i: { title: string; artist: string; bpm: number; key: string; energy?: number; durationSec?: number }) => {
    const c = toCamelot(i.key); if (!c) throw new AppError('invalid', `キーを解釈できません: ${i.key}`);
    return { ...i, camelot: camelotStr(c) };
  };
  const insert = (a: Actor, t: ReturnType<typeof parseTrack>) => {
    try { return Number(db.prepare('INSERT INTO tracks (title, artist, bpm, camelot, energy, duration_sec, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)').run(t.title.trim(), t.artist.trim(), t.bpm, t.camelot, t.energy ?? null, t.durationSec ?? null, a.userId).lastInsertRowid); }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じアーティストの同じ曲があります'); throw e; }
  };
  const addTrack = (a: Actor, i: Parameters<typeof parseTrack>[0]) => write(a, () => ({ id: insert(a, parseTrack(i)), key: parseTrack(i).camelot }));

  /**
   * 曲の取り込み(CSV: title, artist, bpm, key, energy, duration)。1 行ずつ検証し、正しい行だけ登録する。
   * 重複・不正な行は行番号(ヘッダーが 1 行目)つきで返す。キーは Camelot に正規化
   */
  const importCsv = (a: Actor, csv: string) => write(a, () => {
    let rows: Record<string, string>[];
    try { rows = parseCsvObjects(csv, { maxRows: MAX_IMPORT_ROWS }); } catch (e) { throw new AppError('invalid', `CSV を読めません: ${(e as Error).message}`); }
    const out = { inserted: 0, skipped: [] as { line: number; reason: string }[] };
    rows.forEach((r, i) => {
      const line = i + 2; const bpm = Number(r.bpm); const energy = r.energy ? Number(r.energy) : undefined; const dur = r.duration ? Number(r.duration) : undefined;
      if (!r.title?.trim() || !r.artist?.trim()) return void out.skipped.push({ line, reason: '曲名またはアーティストが空です' });
      if (!Number.isFinite(bpm) || bpm < 40 || bpm > 250) return void out.skipped.push({ line, reason: `BPM が範囲外です: ${r.bpm}` });
      if (energy !== undefined && (!Number.isInteger(energy) || energy < 1 || energy > 10)) return void out.skipped.push({ line, reason: `エナジーは 1〜10 です: ${r.energy}` });
      if (dur !== undefined && (!Number.isInteger(dur) || dur < 1)) return void out.skipped.push({ line, reason: `長さが不正です: ${r.duration}` });
      const c = toCamelot(r.key ?? ''); if (!c) return void out.skipped.push({ line, reason: `キーを解釈できません: ${r.key}` });
      try { insert(a, { title: r.title, artist: r.artist, bpm, key: r.key!, energy, durationSec: dur, camelot: camelotStr(c) }); out.inserted++; }
      catch (e) { if (e instanceof AppError && e.code === 'conflict') out.skipped.push({ line, reason: '登録済みの曲です' }); else throw e; }
    });
    return out;
  });
  const list = (q: { bpmMin?: number; bpmMax?: number; key?: string }) => {
    let key: string | undefined; if (q.key !== undefined) { const c = toCamelot(q.key); if (!c) throw new AppError('invalid', `キーを解釈できません: ${q.key}`); key = camelotStr(c); }
    return (db.prepare('SELECT * FROM tracks WHERE bpm >= ? AND bpm <= ? AND (? IS NULL OR camelot = ?) ORDER BY bpm, id').all(q.bpmMin ?? 0, q.bpmMax ?? 1000, key ?? null, key ?? null) as Row[]).map(view);
  };
  /** 次にかける曲の候補: 相性の高い順(テンポが合わせられない曲・自分自身は除く) */
  const next = (id: number, limit = 10, maxPitchPct = 6) => {
    const cur = track(id);
    return (db.prepare('SELECT * FROM tracks WHERE id != ?').all(id) as Row[]).map((r) => ({ r, m: mixScore(mt(cur), mt(r), { maxPitchPct }) })).filter((x) => x.m.score > 0 && x.m.key !== 'none') // テンポだけ合ってもキーがぶつかる曲は候補にしない
      .sort((x, y) => y.m.score - x.m.score || x.r.id - y.r.id).slice(0, limit).map(({ r, m }) => ({ ...view(r), score: m.score, keyRelation: m.key, pitchPct: m.pitchPct, bpmRatio: m.bpmRatio }));
  };
  /** セットの作成: 選んだ曲を、最初の曲(指定がなければ先頭)から相性の良い順に並べる。つなぎが弱いところ(相性 0.5 未満)は weak で知らせる */
  const plan = (ids: number[], startId?: number) => {
    const rows = ids.map(track);
    let r; try { r = orderSet(rows.map(mt), startId === undefined ? undefined : String(startId)); } catch (e) { if (e instanceof RangeError) throw new AppError('invalid', e.message); throw e; }
    const byId = new Map(rows.map((x) => [String(x.id), x]));
    return { order: r.order.map((x) => view(byId.get(x)!)), transitions: r.transitions.map((t) => ({ from: Number(t.from), to: Number(t.to), score: t.score, weak: t.score < 0.5 })) };
  };
  const saveSet = (a: Actor, name: string, ids: number[]) => write(a, () => {
    ids.forEach(track);
    const id = Number(db.prepare('INSERT INTO sets (name, owner_id, created_at) VALUES (?, ?, ?)').run(name, a.userId, now().toISOString()).lastInsertRowid);
    ids.forEach((t, position) => db.prepare('INSERT INTO set_tracks (set_id, position, track_id) VALUES (?, ?, ?)').run(id, position, t));
    return { id };
  });
  const getSet = (a: Actor, id: number) => {
    const s = db.prepare('SELECT * FROM sets WHERE id = ?').get(id) as Row | undefined;
    if (!s) throw new AppError('not_found', 'セットが見つかりません');
    if (s.owner_id !== a.userId && a.role !== 'admin') throw new AppError('forbidden', '他の人のセットは見られません');
    return { id, name: s.name, tracks: (db.prepare('SELECT t.* FROM set_tracks st JOIN tracks t ON t.id = st.track_id WHERE st.set_id = ? ORDER BY st.position').all(id) as Row[]).map(view) };
  };
  return { addTrack, importCsv, list, next, plan, saveSet, getSet };
}
