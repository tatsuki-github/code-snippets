import { stringifyCsv } from './csv';

export type BulkUpsertData = {
  object: string;
  externalIdField: string;
  fields: readonly string[];
  rows: readonly Readonly<Record<string, string>>[];
};
export type SalesforceBulkOptions = { instanceOrigin: string; apiVersion: string; accessToken: string; fetchImpl?: typeof fetch };
type Phase = 'create' | 'upload' | 'close';

export class SalesforceBulkError extends Error {
  constructor(public readonly phase: Phase, public readonly status?: number, public readonly jobId?: string, cause?: unknown) {
    super(`Salesforce Bulk ${phase} failed${status === undefined ? '' : ` (HTTP ${status})`}`, { cause });
    this.name = 'SalesforceBulkError';
  }
}

const API_NAME = /^[a-zA-Z_][a-zA-Z_0-9]*$/;

/** Bulk API 2.0 向け CSV。外部 ID は文字列として保持し、空・重複を API へ送る前に検出する。 */
export function makeBulkUpsertCsv(data: BulkUpsertData): string {
  const { object, externalIdField, fields, rows } = data;
  if (typeof object !== 'string' || !API_NAME.test(object) || !Array.isArray(fields)
    || !fields.every((field) => typeof field === 'string' && API_NAME.test(field))
    || new Set(fields.map((field) => field.toLowerCase())).size !== fields.length || !fields.includes(externalIdField)
    || !Array.isArray(rows) || rows.length === 0) {
    throw new TypeError('invalid Salesforce object, fields or rows');
  }
  const seen = new Set<string>();
  const values = rows.map((row, index) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new TypeError(`invalid Salesforce row ${index + 1}`);
    const id = row[externalIdField];
    if (!Object.hasOwn(row, externalIdField) || typeof id !== 'string' || !id.trim() || id.trim() !== id || id === '#N/A'
      || seen.has(id.toLowerCase())) throw new TypeError(`empty or duplicate Salesforce external ID in row ${index + 1}`);
    seen.add(id.toLowerCase());
    return fields.map((field) => {
      const value = row[field];
      if (!Object.hasOwn(row, field) || typeof value !== 'string' || value.includes('\0')) {
        throw new TypeError(`invalid Salesforce field ${field} in row ${index + 1}`);
      }
      return value;
    });
  });
  // API への直接送信用。数式エスケープで外部 ID や入力値を書き換えない。
  const csv = stringifyCsv([fields, ...values], { bom: false, eol: '\n', guardFormulas: false });
  if (new TextEncoder().encode(csv).byteLength > 100_000_000) throw new RangeError('Salesforce bulk CSV exceeds 100 MB');
  return csv;
}

/** Bulk API 2.0 の job 作成 → CSV PUT → UploadComplete。応答不明時に同じ job を再作成しない。 */
export async function submitBulkUpsert(data: BulkUpsertData, o: SalesforceBulkOptions): Promise<{ jobId: string }> {
  const origin = new URL(o.instanceOrigin);
  if (origin.protocol !== 'https:' || origin.href !== origin.origin + '/' || origin.port
    || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.my\.salesforce\.com$/.test(origin.hostname)
    || !/^v\d{2,3}\.0$/.test(o.apiVersion) || !o.accessToken) {
    throw new TypeError('invalid Salesforce My Domain origin, API version or access token');
  }
  const csv = makeBulkUpsertCsv(data);
  const base = `${origin.origin}/services/data/${o.apiVersion}/jobs/ingest`;
  const send = o.fetchImpl ?? fetch;
  const request = async (phase: Phase, method: string, url: string, body: string, contentType: string, jobId?: string) => {
    let response: Response;
    try {
      response = await send(url, {
        method, body, redirect: 'error',
        headers: { authorization: `Bearer ${o.accessToken}`, 'content-type': contentType, accept: 'application/json' },
      });
    } catch (error) {
      throw new SalesforceBulkError(phase, undefined, jobId, error);
    }
    if (!response.ok) throw new SalesforceBulkError(phase, response.status, jobId);
    return response;
  };
  const created = await request('create', 'POST', base, JSON.stringify({
    object: data.object, operation: 'upsert', externalIdFieldName: data.externalIdField, contentType: 'CSV', lineEnding: 'LF',
  }), 'application/json');
  const job = await created.json().catch((error) => { throw new SalesforceBulkError('create', created.status, undefined, error); });
  const jobId = job?.id;
  if (typeof jobId !== 'string' || !/^[a-zA-Z0-9]{15}(?:[a-zA-Z0-9]{3})?$/.test(jobId)) {
    throw new SalesforceBulkError('create', created.status);
  }
  const url = `${base}/${jobId}`;
  await request('upload', 'PUT', `${url}/batches`, csv, 'text/csv; charset=UTF-8', jobId);
  await request('close', 'PATCH', url, JSON.stringify({ state: 'UploadComplete' }), 'application/json', jobId);
  return { jobId };
}
