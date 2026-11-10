import { getKintoneRecord, KintoneError, toKintoneRecord, updateKintoneRecordAtRevision, type KintoneOptions } from './kintoneApi';

export type KintoneFieldSync = { status: 'unchanged' | 'updated' | 'conflict'; revision: string };

/** API で取得した revision を使い、変更のある文字列フィールドだけを更新する。競合時は上書きしない。 */
export async function syncKintoneStringFields(client: KintoneOptions, app: number, id: number, desired: Record<string, string>): Promise<KintoneFieldSync> {
  if (![app, id].every((n) => Number.isSafeInteger(n) && n > 0)) throw new RangeError('invalid kintone app or record ID');
  if (!desired || typeof desired !== 'object' || Array.isArray(desired)) throw new TypeError('invalid kintone field map');
  const fields = Object.entries(desired);
  if (fields.some(([key, value]) => !key || key.startsWith('$') || typeof value !== 'string')) throw new TypeError('invalid kintone field update');
  const record = await getKintoneRecord(client, app, id);
  const revision = record?.$revision?.value;
  if (typeof revision !== 'string' || !/^\d+$/.test(revision)) throw new TypeError('invalid kintone record revision');
  const changed = fields.filter(([key, value]) => {
    if (!Object.hasOwn(record, key) || typeof record[key]?.value !== 'string') throw new TypeError(`missing or non-string kintone field: ${key}`);
    return record[key].value !== value;
  });
  if (changed.length === 0) return { status: 'unchanged', revision };
  try {
    const next = await updateKintoneRecordAtRevision(client, app, id, revision, toKintoneRecord(Object.fromEntries(changed)));
    return { status: 'updated', revision: next };
  } catch (error) {
    if (error instanceof KintoneError && error.code === 'GAIA_CO02') return { status: 'conflict', revision };
    throw error;
  }
}
