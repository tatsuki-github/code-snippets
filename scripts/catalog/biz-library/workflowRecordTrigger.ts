type Value = string | number | boolean | null;
type Snapshot = { id: string; revision: number; values: Record<string, Value> };

export function evaluateWorkflowRecordChange(before: Snapshot, after: Snapshot, fields: readonly string[]) {
  if (!before.id || before.id !== after.id || !Number.isSafeInteger(before.revision) || before.revision < 0 ||
      !Number.isSafeInteger(after.revision) || after.revision !== before.revision + 1 ||
      !fields.length || new Set(fields).size !== fields.length || fields.some((field) => !field)) {
    throw new TypeError('Noncontiguous or invalid workflow record revisions');
  }
  const changed = fields.filter((field) => {
    const had = Object.hasOwn(before.values, field), has = Object.hasOwn(after.values, field);
    return had !== has || (had && before.values[field] !== after.values[field]);
  });
  return { changed, trigger: changed.length > 0, key: JSON.stringify([after.id, after.revision]) };
}
