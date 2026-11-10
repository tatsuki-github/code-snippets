type Add = { op: 'add'; path: 'members'; value: { value: string }[] };
type Remove = { op: 'remove'; path: string };
export type ScimGroupPatch = {
  schemas: ['urn:ietf:params:scim:api:messages:2.0:PatchOp'];
  Operations: (Add | Remove)[];
};

function members(ids: readonly string[]): Set<string> {
  if (!Array.isArray(ids)) throw new TypeError('メンバー ID の配列が必要です');
  const result = new Set<string>();
  for (const id of ids) {
    if (typeof id !== 'string' || !id.trim()) throw new TypeError('空のメンバー ID は使えません');
    result.add(id);
  }
  return result;
}

/** SCIM グループの現在と希望のメンバー集合を比較し、必要な追加・削除だけを返す。 */
export function planScimGroupPatch(current: readonly string[], desired: readonly string[]): ScimGroupPatch | null {
  const before = members(current);
  const after = members(desired);
  const Operations: ScimGroupPatch['Operations'] = [];
  for (const id of before) {
    if (!after.has(id)) Operations.push({ op: 'remove', path: `members[value eq ${JSON.stringify(id)}]` });
  }
  const additions = [...after].filter((id) => !before.has(id)).map((value) => ({ value }));
  if (additions.length > 0) Operations.push({ op: 'add', path: 'members', value: additions });
  return Operations.length > 0 ? { schemas: ['urn:ietf:params:scim:api:messages:2.0:PatchOp'], Operations } : null;
}
