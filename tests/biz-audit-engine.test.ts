import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { CanonicalJsonError, canonicalize, deepEqualCanonical, diffJson, hashOf, sha256Hex } from '../scripts/catalog/biz-library/canonicalJson';
import { appendEvent, EVENT_LOG_SQL, GENESIS, verifyChain } from '../scripts/catalog/biz-library/hashChain';
import { abs, all, and, any, count, eq, evaluate, exprToText, get, gt, hasKey, inList, KernelError, le, len, lit, lt, not, or, ref, sub, sum, add, ne, ge, type Expr, type Scope } from '../scripts/catalog/biz-library/ruleExpr';
import { checkCompatibility, compareVersions, diffPackages, lintPackage, packageHash, packageShapeIssues, selectPackage, signPackage, verifySignature, type PackageLike } from '../scripts/catalog/biz-library/rulePackage';

describe('canonicalJson', () => {
  it('キー順・空白に依存せず、配列順は保つ。-0 は 0。キーは UTF-16 コード単位順', () => {
    expect(canonicalize({ b: 1, a: [2, 1], c: { z: null, y: 'é' } })).toBe('{"a":[2,1],"b":1,"c":{"y":"é","z":null}}');
    expect(hashOf({ a: 1, b: { c: 2, d: 3 } })).toBe(hashOf({ b: { d: 3, c: 2 }, a: 1 }));
    expect(hashOf([1, 2])).not.toBe(hashOf([2, 1]));
    expect(canonicalize({ n: -0 })).toBe('{"n":0}');
    expect(canonicalize({ '～': 1, '😀': 2 })).toBe('{"😀":2,"～":1}');
    expect(hashOf('x')).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  it.each([[undefined], [Number.NaN], [Number.POSITIVE_INFINITY], [10n], [new Date(0)], [new Map()], [new Set()], ['\ud800'], [() => 1], [Symbol('s')]])('%s を拒否する', (v) => { expect(() => canonicalize({ v })).toThrow(CanonicalJsonError); });
  it('拒否したときは値のパスを示す。循環は拒否、同じ参照の再利用は可。プロトタイプなしのオブジェクトは可', () => {
    try { canonicalize({ a: [{ b: undefined }] }); } catch (e) { expect((e as CanonicalJsonError).path).toBe('.a[0].b'); }
    const a: Record<string, unknown> = {}; a.self = a;
    expect(() => canonicalize(a)).toThrow(/circular/);
    const shared = { x: 1 };
    expect(canonicalize([shared, shared])).toBe('[{"x":1},{"x":1}]');
    expect(canonicalize(Object.assign(Object.create(null), { k: 1 }))).toBe('{"k":1}');
  });
  it('異なる内容は異なるハッシュ（型違い・入れ子違い・文字違い）', () => {
    const hs = [1, '1', true, null, [], {}, [[]], [{}], { a: 1 }, { a: '1' }, 'é', 'é'.normalize('NFD')].map((x) => hashOf(x));
    expect(new Set(hs).size).toBe(hs.length);
  });
  it('deepEqualCanonical と diffJson（add / remove / replace・JSON Pointer のエスケープ）', () => {
    expect(deepEqualCanonical({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
    expect(deepEqualCanonical({ a: 1 }, { a: '1' })).toBe(false);
    expect(diffJson({ a: [1, 2], b: 'x', 'k/e~y': 1 }, { a: [1, 3, 4], c: true, 'k/e~y': 2 })).toEqual([
      { path: '/a/1', op: 'replace', before: 2, after: 3 }, { path: '/a/2', op: 'add', after: 4 }, { path: '/b', op: 'remove', before: 'x' }, { path: '/c', op: 'add', after: true }, { path: '/k~1e~0y', op: 'replace', before: 1, after: 2 },
    ]);
    expect(diffJson({ a: 1 }, { a: 1 })).toEqual([]);
    expect(canonicalize(diffJson({ a: 1 }, { b: 2 }))).toContain('"op":"add"'); // 差分自体も正規化 JSON にできる（undefined を含まない）
  });
});

describe('hashChain', () => {
  const setup = () => { const db = new DatabaseSync(':memory:'); db.exec(EVENT_LOG_SQL); return db; };
  const ev = (n: number) => ({ at: `2030-04-10T03:0${n}:00.000Z`, actor: 'user:1', type: 't', subject: `s${n}`, payload: { n, nested: { b: 1, a: [n] } } });
  it('追記して検証できる。空のチェーンも正常。テナントごとに独立', () => {
    const db = setup();
    expect(verifyChain(db, 'a')).toEqual({ ok: true, count: 0, head: null });
    appendEvent(db, 'a', ev(1)); appendEvent(db, 'b', ev(1)); const h = appendEvent(db, 'a', ev(2));
    expect(h.seq).toBe(2);
    expect(verifyChain(db, 'a')).toMatchObject({ ok: true, count: 2, head: h });
    expect(verifyChain(db, 'b')).toMatchObject({ ok: true, count: 1 });
    expect((db.prepare("SELECT prev_hash FROM event_log WHERE tenant_id = 'a' AND seq = 1").get() as { prev_hash: string }).prev_hash).toBe(GENESIS);
  });
  it('通常の UPDATE / DELETE、連番の飛び、つながらない行の挿入はトリガーが拒否する', () => {
    const db = setup(); appendEvent(db, 'a', ev(1));
    expect(() => db.exec("UPDATE event_log SET actor = 'x'")).toThrow(/append-only/);
    expect(() => db.exec('DELETE FROM event_log')).toThrow(/append-only/);
    expect(() => db.prepare("INSERT INTO event_log VALUES ('a', 5, 'x', 'a', 't', 's', '{}', 'p', 'h')").run()).toThrow(/chain broken/);
    expect(() => db.prepare("INSERT INTO event_log VALUES ('a', 2, 'x', 'a', 't', 's', '{}', 'sha256:bad', 'h')").run()).toThrow(/chain broken/);
  });
  it('トリガーを外した書き換えを検証が検出する: payload / actor / 削除(連番の飛び) / 差し込み', () => {
    for (const [mutate, reason] of [
      ["UPDATE event_log SET payload = '{\"n\":9}' WHERE seq = 2", 'hash_mismatch'],
      ["UPDATE event_log SET actor = 'evil' WHERE seq = 1", 'hash_mismatch'],
      ['DELETE FROM event_log WHERE seq = 2', 'seq_gap'],
    ] as const) {
      const db = setup(); for (let i = 1; i <= 3; i++) appendEvent(db, 'a', ev(i));
      db.exec('DROP TRIGGER event_log_no_update; DROP TRIGGER event_log_no_delete;');
      db.exec(mutate);
      expect(verifyChain(db, 'a')).toMatchObject({ ok: false, reason });
    }
  });
  it('アンカー: 末尾の切り詰めと、全行を整合するよう作り直された場合を検出する', () => {
    const db = setup(); appendEvent(db, 'a', ev(1)); const anchor = appendEvent(db, 'a', ev(2)); appendEvent(db, 'a', ev(3));
    expect(verifyChain(db, 'a', { anchor })).toMatchObject({ ok: true });
    db.exec('DROP TRIGGER event_log_no_delete;'); db.exec('DELETE FROM event_log WHERE seq >= 2');
    expect(verifyChain(db, 'a')).toMatchObject({ ok: true }); // アンカーなしでは見抜けない
    expect(verifyChain(db, 'a', { anchor })).toMatchObject({ ok: false, reason: 'anchor_missing' });
    // 作り直し: seq=1 の payload を変えて以降のハッシュを計算し直す
    const db2 = setup(); appendEvent(db2, 'a', ev(1)); const anchor2 = appendEvent(db2, 'a', ev(2));
    db2.exec('DROP TRIGGER event_log_no_update; DROP TRIGGER event_log_chain_check;');
    let prev = GENESIS;
    for (const r of db2.prepare("SELECT * FROM event_log WHERE tenant_id = 'a' ORDER BY seq").all() as Array<Record<string, string | number>>) {
      const payload = r.seq === 1 ? '{"forged":true}' : String(r.payload);
      const hash = `sha256:${sha256Hex(canonicalize({ v: 1, tenant: 'a', seq: r.seq, prev, at: r.at, actor: r.actor, type: r.type, subject: r.subject, payload }))}`;
      db2.prepare('UPDATE event_log SET payload = ?, prev_hash = ?, hash = ? WHERE seq = ?').run(payload, prev, hash, r.seq); prev = hash;
    }
    expect(verifyChain(db2, 'a')).toMatchObject({ ok: true });
    expect(verifyChain(db2, 'a', { anchor: anchor2 })).toMatchObject({ ok: false, reason: 'anchor_mismatch' });
  });
  it('テーブル名は英小文字と _ だけ（SQL インジェクション対策）', () => {
    const db = setup();
    expect(() => appendEvent(db, 'a', ev(1), 'event_log; DROP TABLE x')).toThrow(RangeError);
    expect(() => verifyChain(db, 'a', { table: 'x y' })).toThrow(RangeError);
  });
  it('payload は文字列のまま保存して検証する（JSON を読み書きし直しても検証が変わらない）', () => {
    const db = setup(); appendEvent(db, 'a', { ...ev(1), payload: { b: 1, a: 2, 日本語: 'テスト' } });
    expect((db.prepare('SELECT payload FROM event_log').get() as { payload: string }).payload).toBe('{"a":2,"b":1,"日本語":"テスト"}');
    expect(verifyChain(db, 'a')).toMatchObject({ ok: true });
  });
});

describe('ruleExpr（3 値論理）', () => {
  const sc = (item: unknown, extra: Record<string, unknown> = {}): Scope => ({ roots: { item: item as never, ...(extra as object) } as never, vars: {}, reads: new Set() });
  const ev = (e: Expr, item: unknown = {}) => evaluate(e, sc(item));
  const P = { $state: 'pending' }, M = { $state: 'missing' };
  it('Kleene: false && unknown = false / true || unknown = true / それ以外の unknown は unknown。not unknown = unknown', () => {
    const u = eq(ref('item.x'), lit(1)); // x が未確定 → unknown
    const T = eq(lit(1), lit(1)), F = eq(lit(1), lit(2));
    const it = { x: P };
    expect(ev(and(F, u), it)).toEqual({ known: true, v: false });
    expect(ev(and(u, F), it)).toEqual({ known: true, v: false });
    expect(ev(and(T, u), it)).toMatchObject({ known: false });
    expect(ev(or(T, u), it)).toEqual({ known: true, v: true });
    expect(ev(or(u, F), it)).toMatchObject({ known: false });
    expect(ev(not(u), it)).toMatchObject({ known: false });
    expect(ev(not(F))).toEqual({ known: true, v: true });
    expect(ev(and(T, T, T))).toEqual({ known: true, v: true });
    expect(ev(or(F, F, F))).toEqual({ known: true, v: false });
  });
  it('未確定・欠損・キー無し・配列の範囲外はすべて unknown で、理由に入力パスが入る', () => {
    expect(ev(ref('item.a'), { a: P })).toEqual({ known: false, pending: ['item.a:pending'] });
    expect(ev(ref('item.a'), { a: M })).toEqual({ known: false, pending: ['item.a:missing'] });
    expect(ev(ref('item.a.b'), { a: { } })).toEqual({ known: false, pending: ['item.a.b:missing'] });
    expect(ev(ref('item.list[3]'), { list: [1] })).toEqual({ known: false, pending: ['item.list[3]:missing'] });
    expect(ev(ref('item'), P)).toMatchObject({ known: false });
    expect(ev(ref('item.a.b'), { a: 5 })).toMatchObject({ known: false });
  });
  it('比較: 整数と ISO 日付。型の違い・日付でない文字列の大小比較は KernelError', () => {
    expect(ev(lt(lit(1), lit(2)))).toEqual({ known: true, v: true });
    expect(ev(ge(lit('2030-03-31'), lit('2030-03-30')))).toEqual({ known: true, v: true });
    expect(ev(le(lit('2030-03-31'), lit('2030-03-31')))).toEqual({ known: true, v: true });
    expect(() => ev(lt(lit('b'), lit('a')))).toThrow(KernelError);
    expect(() => ev(lt(lit(1), lit('2030-03-31')))).toThrow(KernelError);
    expect(() => ev(lt(lit(1.5), lit(2)))).toThrow(KernelError);
    expect(ev(eq(lit({ a: [1, { b: 2 }] }), lit({ a: [1, { b: 2 }] })))).toEqual({ known: true, v: true });
    expect(ev(ne(lit('1'), lit(1)))).toEqual({ known: true, v: true });
    expect(ev(inList(lit(2), lit([1, 2])))).toEqual({ known: true, v: true });
  });
  it('整数演算: add / sub / abs。安全でない整数への桁あふれは KernelError', () => {
    expect(ev(abs(sub(lit(3), lit(10))))).toEqual({ known: true, v: 7 });
    expect(ev(add(lit(1), lit(2), lit(3)))).toEqual({ known: true, v: 6 });
    expect(() => ev(add(lit(Number.MAX_SAFE_INTEGER), lit(1)))).toThrow(/overflow/);
    expect(() => ev(add(lit('a'), lit(1)))).toThrow(KernelError);
  });
  it('any / all / count / sum: 要素の unknown の扱い。空配列、条件つき合計、読んだパスの記録', () => {
    const list = { xs: [{ v: 1 }, { v: 2 }, { v: P }] };
    const gt1 = gt(ref('$e.v'), lit(1));
    expect(ev(any(ref('item.xs'), 'e', gt1), list)).toEqual({ known: true, v: true }); // 2 > 1 が確定していれば unknown があっても true
    expect(ev(all(ref('item.xs'), 'e', gt1), list)).toEqual({ known: true, v: false }); // 1 > 1 が false なので false
    expect(ev(any(ref('item.xs'), 'e', gt(ref('$e.v'), lit(5))), list)).toMatchObject({ known: false, pending: ['item.xs[2].v:pending'] });
    expect(ev(count(ref('item.xs'), 'e', gt1), list)).toMatchObject({ known: false });
    expect(ev(any(ref('item.none'), 'e', lit(true)), { none: [] })).toEqual({ known: true, v: false });
    expect(ev(all(ref('item.none'), 'e', lit(false)), { none: [] })).toEqual({ known: true, v: true });
    expect(ev(count(ref('item.xs'), 'e', gt(ref('$e.v'), lit(0))), { xs: [{ v: 1 }, { v: 2 }] })).toEqual({ known: true, v: 2 });
    expect(ev(sum(ref('item.xs'), 'e', ref('$e.v'), gt(ref('$e.v'), lit(1))), { xs: [{ v: 1 }, { v: 2 }, { v: 5 }] })).toEqual({ known: true, v: 7 });
    expect(ev(sum(ref('item.xs'), 'e', ref('$e.v')), list)).toMatchObject({ known: false });
    expect(ev(len(ref('item.xs')), list)).toEqual({ known: true, v: 3 });
    const s = sc(list); evaluate(any(ref('item.xs'), 'e', gt1), s);
    expect([...s.reads]).toEqual(expect.arrayContaining(['item', 'item.xs', 'item.xs[0]', 'item.xs[0].v', 'item.xs[1]', 'item.xs[1].v']));
  });
  it('辞書: hasKey は“未定義”という確定した事実、get は無ければ unknown。ネストした変数の束縛', () => {
    const ctx = { table: { A: { ok: true } } };
    const s = (e: Expr) => evaluate(e, sc({}, { ref: ctx }));
    expect(s(hasKey(ref('ref.table'), lit('A')))).toEqual({ known: true, v: true });
    expect(s(hasKey(ref('ref.table'), lit('Z')))).toEqual({ known: true, v: false });
    expect(s(get(get(ref('ref.table'), lit('A')), lit('ok')))).toEqual({ known: true, v: true });
    expect(s(get(ref('ref.table'), lit('Z')))).toMatchObject({ known: false });
    expect(s(hasKey(ref('ref.nope'), lit('A')))).toMatchObject({ known: false });
    expect(() => evaluate(ref('$x.y'), sc({}))).toThrow(/unbound/);
    expect(() => evaluate(ref('zzz.y'), sc({}))).toThrow(/unknown root/);
    expect(() => evaluate(hasKey(lit([1]), lit('A')), sc({}))).toThrow(KernelError);
    const nested = any(ref('item.a'), 'x', any(ref('$x.b'), 'y', eq(ref('$y'), lit(3))));
    expect(ev(nested, { a: [{ b: [1] }, { b: [3] }] })).toEqual({ known: true, v: true });
  });
  it('exprToText は人が読める形（演算・量化子・合計）', () => {
    const t = exprToText(and(any(ref('item.xs'), 'e', gt(ref('$e.v'), lit(1))), le(abs(sub(ref('a'), ref('b'))), lit(0))));
    expect(t).toContain('少なくとも1件の $e in item.xs'); expect(t).toContain('abs('); expect(t).toContain('≦');
    expect(exprToText(sum(ref('item.xs'), 'e', ref('$e.v'), gt(ref('$e.v'), lit(1))))).toBe('合計($e in item.xs where $e.v ＞ 1 of $e.v)');
  });
});

describe('rulePackage', () => {
  const rule = (over: Partial<PackageLike['rules'][0]> = {}): PackageLike['rules'][0] => ({ id: 'BL-001', title: 't', severity: 'required', scope: 'item', decide: [{ id: 'd', when: eq(ref('item.x'), lit(1)), outcome: 'Fail', message: 'm' }], remediation: 'r', ...over });
  const pkg = (over: Partial<PackageLike> = {}): PackageLike => ({ id: 'p', version: '1.0.0', effectiveFrom: '2030-01-01', params: { tol: 0 }, rules: [rule()], ...over });
  const KEY = 'k'.repeat(40);
  it('形式検査: 外部 JSON の欠落・型違い・不正な ref・深すぎる式', () => {
    expect(packageShapeIssues(pkg())).toEqual([]);
    for (const bad of [null, 'x', [], { id: 'P!' }, { ...pkg(), rules: [] }, { ...pkg(), params: null }, { ...pkg(), rules: [{ id: 'bad' }] }, { ...pkg(), rules: [rule({ severity: 'x' as never })] }, { ...pkg(), rules: [rule({ decide: [{ id: 'd', when: { op: 'and' } as never, outcome: 'Fail', message: 'm' }] })] }, { ...pkg(), rules: [rule({ decide: [{ id: 'd', when: { ref: '1bad path' } as never, outcome: 'Fail', message: 'm' }] })] }, { ...pkg(), rules: [rule({ decide: [{ id: 'd', when: eq(lit(1), lit(1)), outcome: 'Maybe', message: 'm' }] })] }]) {
      expect(packageShapeIssues(bad).length, JSON.stringify(bad)).toBeGreaterThan(0);
    }
    let deep: Expr = lit(1); for (let i = 0; i < 60; i++) deep = not(deep);
    expect(packageShapeIssues(pkg({ rules: [rule({ decide: [{ id: 'd', when: deep, outcome: 'Fail', message: 'm' }] })] })).some((i) => /深すぎ/.test(i.message))).toBe(true);
  });
  it('lint: 未知の演算・引数の数・未束縛変数・スコープ違反・重複・空の decide・case スコープの excludable', () => {
    expect(lintPackage(pkg())).toEqual([]);
    const msgs = (p: PackageLike) => lintPackage(p).map((i) => i.message).join('\n');
    expect(msgs(pkg({ rules: [rule({ decide: [{ id: 'd', when: { op: 'frob', args: [] } as never, outcome: 'Fail', message: 'm' }] })] }))).toMatch(/未知の演算/);
    expect(msgs(pkg({ rules: [rule({ decide: [{ id: 'd', when: not(lit(true), lit(false)), outcome: 'Fail', message: 'm' }] })] }))).toMatch(/引数の数/);
    expect(msgs(pkg({ rules: [rule({ decide: [{ id: 'd', when: eq(ref('$zz.a'), lit(1)), outcome: 'Fail', message: 'm' }] })] }))).toMatch(/未束縛/);
    expect(msgs(pkg({ rules: [rule({ scope: 'case' })] }))).toMatch(/スコープ/);
    expect(msgs(pkg({ rules: [rule(), rule()] }))).toMatch(/重複/);
    expect(msgs(pkg({ rules: [rule({ decide: [] })] }))).toMatch(/空/);
    expect(msgs(pkg({ rules: [rule({ scope: 'case', excludable: true, decide: [{ id: 'd', when: eq(ref('case.x'), lit(1)), outcome: 'Fail', message: 'm' }] })] }))).toMatch(/対象外/);
    expect(msgs(pkg({ version: '1.0' }))).toMatch(/semver/);
    expect(msgs(pkg({ effectiveFrom: '2030/01/01' }))).toMatch(/effectiveFrom/);
  });
  it('署名: ハッシュ・HMAC。鍵違い・改ざん・短い鍵を拒否', () => {
    const h = packageHash(pkg());
    const sig = signPackage(KEY, h);
    expect(verifySignature(KEY, h, sig)).toBe(true);
    expect(verifySignature('z'.repeat(40), h, sig)).toBe(false);
    expect(verifySignature(KEY, packageHash(pkg({ params: { tol: 1 } })), sig)).toBe(false);
    expect(verifySignature(KEY, h, sig.slice(0, -2))).toBe(false);
    expect(() => signPackage('short', h)).toThrow(RangeError);
    expect(packageHash(pkg())).toBe(packageHash(JSON.parse(JSON.stringify(pkg()))));
  });
  it('意味の変更と表示だけの変更を分ける', () => {
    expect(diffPackages(null, pkg()).changeClass).toBe('initial');
    expect(diffPackages(pkg(), pkg({ rules: [rule({ title: '別の題名', remediation: '別の案内' })] }))).toMatchObject({ changeClass: 'cosmetic', cosmetic: ['BL-001'] });
    expect(diffPackages(pkg(), pkg({ rules: [rule({ severity: 'advisory' })] }))).toMatchObject({ changeClass: 'semantic', semantic: ['BL-001'] });
    expect(diffPackages(pkg(), pkg({ params: { tol: 5 } }))).toMatchObject({ changeClass: 'semantic', paramsChanged: true });
    expect(diffPackages(pkg(), pkg({ rules: [rule(), rule({ id: 'BL-002' })] }))).toMatchObject({ changeClass: 'semantic', added: ['BL-002'] });
    expect(diffPackages(pkg({ rules: [rule(), rule({ id: 'BL-002' })] }), pkg())).toMatchObject({ changeClass: 'semantic', removed: ['BL-002'] });
    expect(diffPackages(pkg(), pkg({ rules: [rule({ decide: [{ id: 'd', when: eq(ref('item.x'), lit(2)), outcome: 'Fail', message: 'm' }] })] })).semantic).toEqual(['BL-001']);
  });
  it('版上げ規則: 古い版・同じ版は不可。意味変更は minor 以上かつ適用開始日が後。表示変更は patch でよい', () => {
    const prev = { pkg: pkg() };
    expect(checkCompatibility(null, pkg()).ok).toBe(true);
    expect(checkCompatibility(prev, pkg()).ok).toBe(false);
    expect(checkCompatibility(prev, pkg({ version: '0.9.9' })).ok).toBe(false);
    const sem = { rules: [rule({ severity: 'advisory' })] };
    expect(checkCompatibility(prev, pkg({ ...sem, version: '1.0.1', effectiveFrom: '2030-06-01' }))).toMatchObject({ ok: false });
    expect(checkCompatibility(prev, pkg({ ...sem, version: '1.1.0', effectiveFrom: '2030-01-01' }))).toMatchObject({ ok: false });
    expect(checkCompatibility(prev, pkg({ ...sem, version: '1.1.0', effectiveFrom: '2030-06-01' })).ok).toBe(true);
    expect(checkCompatibility(prev, pkg({ ...sem, version: '2.0.0', effectiveFrom: '2030-06-01' })).ok).toBe(true);
    expect(checkCompatibility(prev, pkg({ version: '1.0.1', rules: [rule({ title: 'x' })] })).ok).toBe(true);
  });
  it('基準日に有効な版を選ぶ（文字列比較でなく数値で版を比べる: 1.10.0 > 1.9.0）', () => {
    const rows = [{ version: '1.9.0', effective_from: '2030-01-01' }, { version: '1.10.0', effective_from: '2030-02-01' }, { version: '2.0.0', effective_from: '2031-01-01' }];
    expect(selectPackage(rows, '2029-12-31')).toBeNull();
    expect(selectPackage(rows, '2030-01-15')?.version).toBe('1.9.0');
    expect(selectPackage(rows, '2030-02-01')?.version).toBe('1.10.0');
    expect(selectPackage(rows, '2035-01-01')?.version).toBe('2.0.0');
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
  });
});

import { isWellFormedString } from '../scripts/catalog/biz-library/canonicalJson';
describe('isWellFormedString', () => {
  it('単独サロゲートだけを検出する（対のサロゲート・絵文字は正常）', () => {
    expect(isWellFormedString('日本語😀abc')).toBe(true);
    for (const bad of ['\ud800', 'a\udc00', '\ud800a', '😀\ud83d', '\udc00\ud800']) expect(isWellFormedString(bad)).toBe(false);
    expect(isWellFormedString('')).toBe(true);
  });
});
