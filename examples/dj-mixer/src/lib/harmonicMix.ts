/**
 * DJ のハーモニックミキシング（曲のつなぎの相性）。キーは Camelot ホイール（1A〜12A = マイナー、1B〜12B = メジャー）に正規化して扱う。
 * - toCamelot: 'Am'・'A minor'・'F#m'・'Db'・'Bb major'・'8A'・'08b' などを Camelot へ。解釈できなければ null
 * - keyRelation / keyScore: 2 曲のキーの関係と相性（0〜1）。同じキー 1、隣（±1、同じ長短）0.9、平行調（同じ数字で長短違い）0.9、
 *     +2（エナジーブースト）0.6、斜め（±1 で長短違い）0.5、+7 0.5、それ以外 0
 * - bpmShiftPct: 曲 B を曲 A のテンポに合わせるのに必要なピッチ変更（%）。倍テンポ・半テンポも候補にして変更が最小のもの。範囲（既定 ±6%）を超えると合わせられない
 * - shiftedKey: ピッチを pct 動かしたとき（キーロックなし）のキー（半音単位に丸める）
 * - mixScore: キー 0.6 + テンポ 0.4 の相性（0〜1）。テンポが範囲外なら 0。エナジー（1〜10）の差が大きいと減点
 * - orderSet: 最初の曲から、次に相性の良い曲を順に選んで並べる（貪欲法。最適な並びではない）
 */
export type Camelot = { n: number; mode: 'A' | 'B' };
const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const camelOf = (pc: number, minor: boolean): Camelot => { const major = minor ? (pc + 3) % 12 : pc; return { n: ((((major * 7) % 12) + 7) % 12) + 1, mode: minor ? 'A' : 'B' }; };
const pcOf = (c: Camelot): number => { const majorPc = (((c.n - 1 - 7 + 12) % 12) * 7) % 12; return c.mode === 'B' ? majorPc : (majorPc + 9) % 12; }; // 7 の逆元は 7

export function toCamelot(key: string): Camelot | null {
  const s = key.trim().normalize('NFKC');
  const c = /^0?([1-9]|1[0-2])\s*([ABab])$/.exec(s);
  if (c) return { n: Number(c[1]), mode: c[2]!.toUpperCase() as 'A' | 'B' };
  const m = /^([A-G])([#b]?)\s*(m|min|minor|maj|major)?$/.exec(s.replace(/♯/g, '#').replace(/♭/g, 'b'));
  if (!m) return null;
  const pc = (NAMES[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  return camelOf(pc, m[3] === 'm' || m[3] === 'min' || m[3] === 'minor');
}
export const camelotStr = (c: Camelot) => `${c.n}${c.mode}`;

export type Relation = 'same' | 'adjacent' | 'relative' | 'energy_boost' | 'diagonal' | 'plus7' | 'none';
export function keyRelation(a: Camelot, b: Camelot): Relation {
  const d = (b.n - a.n + 12) % 12; // 時計回りの差 0〜11
  if (a.mode === b.mode) { if (d === 0) return 'same'; if (d === 1 || d === 11) return 'adjacent'; if (d === 2) return 'energy_boost'; if (d === 7) return 'plus7'; return 'none'; }
  if (d === 0) return 'relative'; if (d === 1 || d === 11) return 'diagonal'; return 'none';
}
const KEY_SCORE: Record<Relation, number> = { same: 1, adjacent: 0.9, relative: 0.9, energy_boost: 0.6, diagonal: 0.5, plus7: 0.5, none: 0 };
export function keyScore(a: string, b: string): { score: number; relation: Relation } | null {
  const x = toCamelot(a), y = toCamelot(b); if (!x || !y) return null;
  const relation = keyRelation(x, y); return { score: KEY_SCORE[relation], relation };
}

/** B のテンポを A に合わせるのに必要な変更(%)。倍テンポ・半テンポも候補にして絶対値が最小のもの。 */
export function bpmShiftPct(aBpm: number, bBpm: number): { pct: number; ratio: 1 | 2 | 0.5 } {
  if (!(aBpm > 0 && aBpm < 1000) || !(bBpm > 0 && bBpm < 1000)) throw new RangeError('bpm must be between 0 and 1000');
  const cands = ([1, 2, 0.5] as const).map((ratio) => ({ ratio, pct: (aBpm / (bBpm * ratio) - 1) * 100 }));
  const best = cands.sort((p, q) => Math.abs(p.pct) - Math.abs(q.pct) || p.ratio - q.ratio)[0]!;
  return { pct: Math.round(best.pct * 100) / 100, ratio: best.ratio };
}
export function shiftedKey(key: string, pitchPct: number): Camelot | null {
  const c = toCamelot(key); if (!c) return null;
  if (!(pitchPct > -50 && pitchPct < 100)) throw new RangeError('pitchPct out of range');
  const semis = Math.round(12 * Math.log2(1 + pitchPct / 100));
  return camelOf(((pcOf(c) + semis) % 12 + 12) % 12, c.mode === 'A');
}

export type Track = { id: string; bpm: number; key: string; /** 1〜10。 */ energy?: number };
export type MixScore = { score: number; key: Relation; pitchPct: number; bpmRatio: 1 | 2 | 0.5; reason?: 'bpm_out_of_range' | 'unknown_key' };
export function mixScore(a: Track, b: Track, o: { maxPitchPct?: number; maxEnergyJump?: number } = {}): MixScore {
  const max = o.maxPitchPct ?? 6; const k = keyScore(a.key, b.key);
  const t = bpmShiftPct(a.bpm, b.bpm);
  if (!k) return { score: 0, key: 'none', pitchPct: t.pct, bpmRatio: t.ratio, reason: 'unknown_key' };
  if (Math.abs(t.pct) > max) return { score: 0, key: k.relation, pitchPct: t.pct, bpmRatio: t.ratio, reason: 'bpm_out_of_range' };
  const tempo = 1 - Math.abs(t.pct) / max; // 変更が小さいほど 1
  let score = 0.6 * k.score + 0.4 * tempo;
  if (a.energy !== undefined && b.energy !== undefined) { const jump = Math.abs(a.energy - b.energy); const lim = o.maxEnergyJump ?? 3; if (jump > lim) score *= Math.max(0, 1 - (jump - lim) * 0.15); }
  return { score: Math.round(score * 1000) / 1000, key: k.relation, pitchPct: t.pct, bpmRatio: t.ratio };
}
export function orderSet(tracks: readonly Track[], startId?: string, o: { maxPitchPct?: number; maxEnergyJump?: number } = {}): { order: string[]; transitions: { from: string; to: string; score: number }[] } {
  if (new Set(tracks.map((t) => t.id)).size !== tracks.length) throw new RangeError('duplicate track id');
  if (tracks.length === 0) return { order: [], transitions: [] };
  const rest = [...tracks]; const startIdx = startId === undefined ? 0 : rest.findIndex((t) => t.id === startId);
  if (startIdx < 0) throw new RangeError(`unknown start track: ${startId}`);
  const order = [rest.splice(startIdx, 1)[0]!]; const transitions: { from: string; to: string; score: number }[] = [];
  while (rest.length) {
    const cur = order[order.length - 1]!;
    let bi = 0, bs = -1;
    rest.forEach((c, i) => { const s = mixScore(cur, c, o).score; if (s > bs) { bs = s; bi = i; } }); // 同点は入力順が先のもの
    const next = rest.splice(bi, 1)[0]!; transitions.push({ from: cur.id, to: next.id, score: bs }); order.push(next);
  }
  return { order: order.map((t) => t.id), transitions };
}
