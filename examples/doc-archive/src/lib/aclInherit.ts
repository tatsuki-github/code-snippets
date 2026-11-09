/**
 * フォルダ階層のアクセス権の継承（文書管理・共有ドライブ）。フォルダ・文書の木と、各ノードに付けた許可（allow）・拒否（deny）から、
 * ある利用者（本人とその所属グループ）の「実効の権限」を求める。
 * - 権限の段階: view(1) < edit(2) < delete(3) < manage(4)。上の段階は下の段階を含む
 * - 継承: 子は親の権限を引き継ぐ。ノードの inherit を false にすると親から切り離し、そのノード自身の設定だけで決まる
 * - 許可は積み上がる（親から継承した権限と、そのノードの許可の高いほう）。拒否は「その段階以上を禁止」（deny edit なら view まで）で、同じノードでは許可より強い。
 *   親の拒否を子で許可し直すと、子では許可が有効（より具体的な設定が優先）
 * - effectiveLevel: 実効の権限と、どのノードのどの設定で決まったかの理由
 * - accessibleNodes: 見られるノード一覧。権限がなくても、権限のある子孫への「通り道」になる祖先は traverseOnly（名前だけ見える・中身は見えない）で含められる
 * - validateTree / wouldCreateCycle: 木の整合（ループ・存在しない親・深さ）と、移動でループになるかの検査
 * principal は 'user:ID' / 'group:名前' のような文字列で、呼び出し側が利用者に対応する一覧を渡す。
 */
export const LEVELS = { none: 0, view: 1, edit: 2, delete: 3, manage: 4 } as const;
export type LevelName = keyof typeof LEVELS;
export type Node = { id: string; parentId: string | null; /** false で親からの継承を切る（既定 true）。 */ inherit?: boolean };
export type Entry = { nodeId: string; principal: string; allow?: LevelName; deny?: LevelName };
export type Reason = { nodeId: string; principal: string; kind: 'allow' | 'deny' | 'inherit_break'; level?: LevelName };
export type Effective = { level: LevelName; value: number; reasons: Reason[] };
const NAMES = ['none', 'view', 'edit', 'delete', 'manage'] as const;
const MAX_DEPTH = 64;

export function validateTree(nodes: readonly Node[]): string[] {
  const errs: string[] = []; const byId = new Map<string, Node>();
  for (const n of nodes) { if (byId.has(n.id)) errs.push(`重複した ID: ${n.id}`); byId.set(n.id, n); }
  for (const n of nodes) {
    if (n.parentId !== null && !byId.has(n.parentId)) errs.push(`存在しない親: ${n.id} → ${n.parentId}`);
    let cur: Node | undefined = n; let depth = 0; const seen = new Set<string>();
    while (cur && cur.parentId !== null) { if (seen.has(cur.id)) { errs.push(`ループ: ${n.id}`); break; } seen.add(cur.id); cur = byId.get(cur.parentId); if (++depth > MAX_DEPTH) { errs.push(`深すぎる階層: ${n.id}`); break; } }
  }
  return [...new Set(errs)];
}
export function wouldCreateCycle(nodes: readonly Node[], nodeId: string, newParentId: string | null): boolean {
  if (newParentId === null) return false; if (newParentId === nodeId) return true;
  const byId = new Map(nodes.map((n) => [n.id, n])); let cur = byId.get(newParentId); let n = 0;
  while (cur) { if (cur.id === nodeId) return true; if (cur.parentId === null || ++n > MAX_DEPTH * 2) break; cur = byId.get(cur.parentId); }
  return false;
}

function prepare(nodes: readonly Node[], entries: readonly Entry[], principals: readonly string[]) {
  const errs = validateTree(nodes); if (errs.length) throw new RangeError(`invalid tree: ${errs[0]}`);
  const who = new Set(principals); const byNode = new Map<string, Entry[]>();
  for (const e of entries) { if (e.allow && !(e.allow in LEVELS) || e.deny && !(e.deny in LEVELS)) throw new RangeError('invalid level'); if (who.has(e.principal)) (byNode.get(e.nodeId) ?? byNode.set(e.nodeId, []).get(e.nodeId)!).push(e); }
  return { byId: new Map(nodes.map((n) => [n.id, n])), byNode };
}
function level(id: string, ctx: ReturnType<typeof prepare>, memo: Map<string, Effective>): Effective {
  const hit = memo.get(id); if (hit) return hit;
  const n = ctx.byId.get(id)!; const reasons: Reason[] = []; let v = 0;
  if (n.parentId !== null && n.inherit !== false) { const p = level(n.parentId, ctx, memo); v = p.value; reasons.push(...p.reasons); }
  else if (n.parentId !== null) reasons.push({ nodeId: id, principal: '', kind: 'inherit_break' });
  const es = ctx.byNode.get(id) ?? [];
  for (const e of es) if (e.allow && LEVELS[e.allow] > v) { v = LEVELS[e.allow]; reasons.push({ nodeId: id, principal: e.principal, kind: 'allow', level: e.allow }); }
  for (const e of es) if (e.deny && LEVELS[e.deny] >= 1 && v >= LEVELS[e.deny]) { v = LEVELS[e.deny] - 1; reasons.push({ nodeId: id, principal: e.principal, kind: 'deny', level: e.deny }); } // 同じノードでは拒否が許可に勝つ
  const r = { level: NAMES[v]!, value: v, reasons }; memo.set(id, r); return r;
}
export function effectiveLevel(nodes: readonly Node[], entries: readonly Entry[], principals: readonly string[], nodeId: string): Effective {
  const ctx = prepare(nodes, entries, principals);
  if (!ctx.byId.has(nodeId)) throw new RangeError(`unknown node: ${nodeId}`);
  return level(nodeId, ctx, new Map());
}
export const can = (e: Effective, need: LevelName): boolean => e.value >= LEVELS[need] && LEVELS[need] > 0;

export function accessibleNodes(nodes: readonly Node[], entries: readonly Entry[], principals: readonly string[], o: { min?: LevelName; includeTraverse?: boolean } = {}): { id: string; level: LevelName; traverseOnly: boolean }[] {
  const ctx = prepare(nodes, entries, principals); const memo = new Map<string, Effective>(); const min = LEVELS[o.min ?? 'view'];
  const ok = new Set(nodes.filter((n) => level(n.id, ctx, memo).value >= min && min > 0).map((n) => n.id));
  const out = new Map<string, boolean>(); for (const id of ok) out.set(id, false);
  if (o.includeTraverse) for (const id of ok) for (let p = ctx.byId.get(id)!.parentId; p !== null; p = ctx.byId.get(p)!.parentId) if (!out.has(p)) out.set(p, true); // 通り道の祖先
  return nodes.filter((n) => out.has(n.id)).map((n) => ({ id: n.id, level: level(n.id, ctx, memo).level, traverseOnly: out.get(n.id)! }));
}
