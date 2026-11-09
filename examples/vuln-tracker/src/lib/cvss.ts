/**
 * CVSS v3.1 の基本評価値（Base Score）。脆弱性管理・SBOM・セキュリティ診断のレポート向け。
 * - parseVector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H" を検証して読む（抜け・重複・未知の値・順序違いは例外。CVSS:3.0 は 3.0 として計算）
 * - baseScore: 仕様 (FIRST CVSS v3.1) の式どおり。切り上げは 3.1 の Roundup（浮動小数の誤差を整数で避ける）
 * - severity: 0.0 None / 0.1〜3.9 Low / 4.0〜6.9 Medium / 7.0〜8.9 High / 9.0〜10.0 Critical
 * 時間的評価（Temporal）・環境評価（Environmental）は扱わない。v2 / v4.0 のベクターは別の式なので例外にする。
 */
export type Metrics = { AV: 'N' | 'A' | 'L' | 'P'; AC: 'L' | 'H'; PR: 'N' | 'L' | 'H'; UI: 'N' | 'R'; S: 'U' | 'C'; C: 'H' | 'L' | 'N'; I: 'H' | 'L' | 'N'; A: 'H' | 'L' | 'N' };
export type Severity = 'none' | 'low' | 'medium' | 'high' | 'critical';

const ALLOWED: { [K in keyof Metrics]: readonly string[] } = { AV: ['N', 'A', 'L', 'P'], AC: ['L', 'H'], PR: ['N', 'L', 'H'], UI: ['N', 'R'], S: ['U', 'C'], C: ['H', 'L', 'N'], I: ['H', 'L', 'N'], A: ['H', 'L', 'N'] };
const ORDER = Object.keys(ALLOWED) as (keyof Metrics)[];

export function parseVector(vector: string): { version: '3.0' | '3.1'; metrics: Metrics } {
  const parts = vector.trim().split('/');
  const head = /^CVSS:(3\.[01])$/.exec(parts[0] ?? '');
  if (!head) throw new RangeError('unsupported CVSS vector (CVSS:3.0 / CVSS:3.1 only)');
  const found: Partial<Record<keyof Metrics, string>> = {};
  for (const p of parts.slice(1)) {
    const [k, val, extra] = p.split(':');
    if (extra !== undefined || !k || !val || !(k in ALLOWED)) throw new RangeError(`invalid metric: ${p}`);
    const key = k as keyof Metrics;
    if (found[key] !== undefined) throw new RangeError(`duplicate metric: ${k}`);
    if (!ALLOWED[key].includes(val)) throw new RangeError(`invalid value for ${k}: ${val}`);
    found[key] = val;
  }
  for (const k of ORDER) if (found[k] === undefined) throw new RangeError(`missing metric: ${k}`);
  return { version: head[1] as '3.0' | '3.1', metrics: found as Metrics };
}

/** CVSS v3.1 の Roundup: 小数 1 桁へ切り上げ。浮動小数の誤差（4.000000001 が 4.1 になる）を整数で避ける。 */
export function roundUp(x: number): number {
  const i = Math.round(x * 100000);
  return i % 10000 === 0 ? i / 100000 : (Math.floor(i / 10000) + 1) / 10;
}
/** 3.0 の Roundup（単純な切り上げ）。3.0 のベクターの計算に使う。 */
const roundUp30 = (x: number) => Math.ceil(x * 10) / 10;

export function baseScore(m: Metrics, version: '3.0' | '3.1' = '3.1'): number {
  const changed = m.S === 'C';
  const av = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 }[m.AV];
  const ac = { L: 0.77, H: 0.44 }[m.AC];
  const pr = { N: 0.85, L: changed ? 0.68 : 0.62, H: changed ? 0.5 : 0.27 }[m.PR];
  const ui = { N: 0.85, R: 0.62 }[m.UI];
  const cia = { H: 0.56, L: 0.22, N: 0 };
  const iss = 1 - (1 - cia[m.C]) * (1 - cia[m.I]) * (1 - cia[m.A]);
  const impact = changed ? 7.52 * (iss - 0.029) - 3.25 * (iss - 0.02) ** 15 : 6.42 * iss;
  if (impact <= 0) return 0;
  const exploitability = 8.22 * av * ac * pr * ui;
  const up = version === '3.1' ? roundUp : roundUp30;
  return changed ? up(Math.min(1.08 * (impact + exploitability), 10)) : up(Math.min(impact + exploitability, 10));
}

export function severity(score: number): Severity {
  if (!(score >= 0 && score <= 10)) throw new RangeError('score must be between 0 and 10');
  return score === 0 ? 'none' : score < 4 ? 'low' : score < 7 ? 'medium' : score < 9 ? 'high' : 'critical';
}

/** ベクター文字列から 基本評価値・深刻度をまとめて。 */
export function score(vector: string): { score: number; severity: Severity; version: '3.0' | '3.1'; metrics: Metrics } {
  const { version, metrics } = parseVector(vector);
  const s = baseScore(metrics, version);
  return { score: s, severity: severity(s), version, metrics };
}
