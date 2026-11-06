import type { CaseInput } from './kernel/kernel';
import { isTag, type Json } from './lib/ruleExpr';
import { isWellFormedString } from './lib/canonicalJson';

/**
 * 入力スキーマ v0 の検証。カーネルに渡す前に必ず通す（カーネルは型エラーを例外にするため、検証済みなら例外は起きない）。
 * - 金額は安全な整数（円）。小数や 1e21 は拒否する
 * - 日付は実在する YYYY-MM-DD（2 月 30 日は拒否）
 * - 値は「確定値」または {$state:'pending'|'missing'}。それ以外のオブジェクトの $state は拒否
 * - 未知のキーも許す（ルールが読むため）が、itemId の重複・空は拒否
 */
export type SchemaIssue = { path: string; message: string };
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
export function isRealDate(s: string): boolean {
  const m = DATE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function validateCaseInput(x: unknown): SchemaIssue[] {
  const issues: SchemaIssue[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

  const walk = (v: unknown, path: string, depth: number): void => {
    if (depth > 12) { add(path, '入れ子が深すぎます'); return; }
    if (v === null || typeof v === 'boolean' || typeof v === 'string') {
      if (typeof v === 'string' && !isWellFormedString(v)) add(path, '不正な文字（単独サロゲート）を含みます');
      return;
    }
    if (typeof v === 'number') { if (!Number.isSafeInteger(v)) add(path, '数値は安全な整数のみ許可します（金額は円の整数）'); return; }
    if (Array.isArray(v)) { v.forEach((e, i) => walk(e, `${path}[${i}]`, depth + 1)); return; }
    if (isObj(v)) {
      if ('$state' in v && !isTag(v)) { add(path, '$state は pending / missing のみ指定できます'); return; }
      if (isTag(v)) return;
      for (const [k, e] of Object.entries(v)) {
        if (/(date|Date|^valid(From|To)$|^period(Start|End)$|^asOf$)/.test(k) && typeof e === 'string' && !isRealDate(e)) add(`${path}.${k}`, `実在する YYYY-MM-DD の日付ではありません: ${e}`);
        walk(e, `${path}.${k}`, depth + 1);
      }
      return;
    }
    add(path, `使えない型です (${typeof v})`); // undefined / bigint / function
  };
  walk(x, '$', 0);
  if (!isObj(x)) { add('$', 'オブジェクトが必要です'); return issues; }
  if (x.schemaVersion !== 0) add('$.schemaVersion', 'schemaVersion は 0 のみ対応しています');
  if (typeof x.caseId !== 'string' || x.caseId === '') add('$.caseId', 'caseId が必要です');
  if (!isObj(x.case)) add('$.case', 'case が必要です');
  if (!isObj(x.ref)) add('$.ref', 'ref が必要です');
  if (!Array.isArray(x.items)) add('$.items', 'items が必要です');
  else {
    const ids = new Set<string>();
    x.items.forEach((it, i) => {
      if (!isObj(it) || typeof it.itemId !== 'string' || it.itemId === '') { add(`$.items[${i}].itemId`, 'itemId が必要です'); return; }
      if (ids.has(it.itemId)) add(`$.items[${i}].itemId`, `itemId が重複しています: ${it.itemId}`);
      ids.add(it.itemId);
    });
  }
  return issues;
}

export const assertCaseInput = (x: unknown): CaseInput => {
  const issues = validateCaseInput(x);
  if (issues.length) throw new Error(`invalid case input: ${issues.map((i) => `${i.path} ${i.message}`).join('; ')}`);
  return x as CaseInput;
};
export type { Json };
