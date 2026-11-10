import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { readGitHubPrReview } from '../scripts/catalog/biz-library/githubPrWebhook';
import { planS3Multipart, presignS3UploadPart, s3CompletionParts } from '../scripts/catalog/biz-library/s3Multipart';
import { presignUrl } from '../scripts/catalog/biz-library/s3Presign';
import { makeBulkUpsertCsv, submitBulkUpsert } from '../scripts/catalog/biz-library/salesforceBulkUpsert';
import { reviewTerraformPlan } from '../scripts/catalog/biz-library/terraformPlanGate';
import { checkTextContrast } from '../scripts/catalog/biz-library/wcagTextContrast';

const signing = {
  accessKeyId: 'fixture-access-key', secretAccessKey: 'fixture-secret-key', region: 'us-east-1',
  bucket: 'examplebucket', key: 'a b/video.mp4', now: new Date('2026-11-10T00:00:00Z'),
};

describe('S3 multipart', () => {
  it('10,000 パート以内の連続範囲を計算し、容量上限を検査する', () => {
    const max = 5 * 1024 ** 3 * 10_000;
    const parts = planS3Multipart(max);
    expect(parts).toHaveLength(10_000);
    expect(parts[0]).toEqual({ partNumber: 1, start: 0, endExclusive: 5 * 1024 ** 3 });
    expect(parts.at(-1)?.endExclusive).toBe(max);
    expect(() => planS3Multipart(max + 1)).toThrow(/size/);
    expect(() => planS3Multipart(100, 5 * 1024 ** 2 - 1)).toThrow(/part size/);
  });

  it('UploadId と PartNumber を PUT 署名に含め、全パートが揃ったときだけ完了リストを返す', async () => {
    const url = new URL(await presignS3UploadPart(signing, 'a+/=', 7));
    expect(url.pathname).toBe('/a%20b/video.mp4');
    expect(url.searchParams.get('uploadId')).toBe('a+/=');
    expect(url.searchParams.get('partNumber')).toBe('7');
    const changed = new URL(await presignS3UploadPart(signing, 'a+/=', 8));
    expect(changed.searchParams.get('X-Amz-Signature')).not.toBe(url.searchParams.get('X-Amz-Signature'));
    const part = { partNumber: 1, eTag: '"opaque-tag"' };
    expect(s3CompletionParts(1, [part])).toEqual([{ PartNumber: 1, ETag: '"opaque-tag"' }]);
    expect(() => s3CompletionParts(2, [part])).toThrow(/missing S3 part 2/);
    expect(() => s3CompletionParts(2, [part, part])).toThrow(/duplicate/);
  });

  it('SigV4 は URI エンコード後に並べ替え、正規化や署名パラメーターの重複を防ぐ', async () => {
    const signed = await presignUrl({ ...signing, query: { z: '1', 'é': '2', 'x-amz-checksum-sha256': 'value' } });
    expect(new URL(signed).search).toMatch(/^\?%C3%A9=2&X-Amz-Algorithm=/);
    expect(new URL(signed).searchParams.get('x-amz-checksum-sha256')).toBe('value');
    await expect(presignUrl({ ...signing, key: 'a/./b' })).rejects.toThrow(/object key/);
    await expect(presignUrl({ ...signing, query: { 'x-amz-signature': 'override' } })).rejects.toThrow(/signing query/);
  });
});

describe('Terraform Plan review', () => {
  const plan = { format_version: '1.2', planned_values: {} };
  const change = (actions: string[]) => ({ mode: 'managed', address: 'terraform_data.demo', change: { actions, before: { secret: 'omitted' } } });
  it('置換順の違いと置き換え時の管理解除を区別し、属性値を返さない', () => {
    expect(reviewTerraformPlan({
      ...plan, resource_changes: [change(['delete', 'create']), change(['create', 'delete']), change(['create', 'forget'])],
    })).toEqual({
      requiresReview: true, findings: [
        { reason: 'replace', address: 'terraform_data.demo' },
        { reason: 'replace', address: 'terraform_data.demo' },
        { reason: 'forget', address: 'terraform_data.demo' },
      ],
    });
  });

  it('エラー、遅延された変更、アクション実行を検出し、State や未知の変更を拒否する', () => {
    expect(reviewTerraformPlan({ ...plan, applyable: false })).toEqual({ requiresReview: false, findings: [] });
    expect(reviewTerraformPlan({
      ...plan, errored: true, deferred_changes: [{}], action_invocations: [{}],
    }).findings).toEqual([{ reason: 'plan-errored' }, { reason: 'incomplete-plan' }, { reason: 'action-invocations' }]);
    expect(() => reviewTerraformPlan({ format_version: '1.0', values: {} })).toThrow(/planned_values/);
    expect(() => reviewTerraformPlan({ ...plan, resource_changes: [change(['future-action'])] })).toThrow(/action combination/);
  });
});

describe('Salesforce Bulk upsert', () => {
  const data = { object: 'Account', externalIdField: 'External__c', fields: ['External__c', 'Name'], rows: [{ External__c: '0001', Name: '社,名' }] };
  const config = { instanceOrigin: 'https://demo.my.salesforce.com', apiVersion: 'v66.0', accessToken: 'fixture-token' };
  const jobId = '750000000000001AAA';
  it('外部 ID を加工せず CSV に入れ、空や大小文字違いの重複を送信前に拒否する', () => {
    expect(makeBulkUpsertCsv(data)).toBe('External__c,Name\n0001,"社,名"\n');
    expect(() => makeBulkUpsertCsv({ ...data, rows: [{ External__c: '#N/A', Name: 'a' }] })).toThrow(/external ID/);
    expect(() => makeBulkUpsertCsv({ ...data, rows: [{ External__c: 'ABC', Name: 'a' }, { External__c: 'abc', Name: 'b' }] }))
      .toThrow(/duplicate/);
  });

  it('途中失敗は既知のジョブ ID とフェーズを返し、ジョブを自動再作成しない', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ id: jobId }, { status: 201 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    await expect(submitBulkUpsert(data, { ...config, fetchImpl })).rejects.toMatchObject({ phase: 'upload', jobId, status: 503 });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    await expect(submitBulkUpsert(data, { ...config, instanceOrigin: 'https://demo.my.salesforce.com.evil.invalid', fetchImpl })).rejects.toThrow(/My Domain/);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});

describe('GitHub PR intake', () => {
  const secret = 'fixture-secret';
  const deliveryId = '11111111-2222-4333-8444-555555555555';
  const head = { sha: 'a'.repeat(40), repo: { full_name: 'example/repo' } };
  const pr = { draft: false, base: { ref: 'main' }, head };
  const config = { secret, repository: 'example/repo', baseRefs: ['main'] };
  const webhook = (pull_request: unknown) => {
    const raw = Buffer.from(JSON.stringify({ action: 'opened', number: 9, repository: { full_name: 'example/repo' }, pull_request }));
    const signature = createHmac('sha256', secret).update(raw).digest('hex');
    return { raw, headers: new Headers({
      'x-hub-signature-256': 'sha256=' + signature, 'x-github-event': 'pull_request', 'x-github-delivery': deliveryId,
    }) };
  };
  it('バイト改ざんとリポジトリ違いを拒否し、ドラフトやフォークは受付対象外にする', async () => {
    const { raw, headers } = webhook(pr);
    expect(await readGitHubPrReview(raw, headers, config)).toMatchObject({ number: 9, headSha: head.sha, deliveryId });
    await expect(readGitHubPrReview(Buffer.concat([raw, Buffer.from(' ')]), headers, config)).rejects.toThrow(/signature/);
    await expect(readGitHubPrReview(raw, headers, { ...config, repository: 'elsewhere/repo' })).rejects.toThrow(/repository/);
    for (const skipped of [{ ...pr, draft: true }, { ...pr, head: { ...head, repo: { full_name: 'someone/fork' } } }, { ...pr, base: { ref: 'dev' } }]) {
      const { raw, headers } = webhook(skipped);
      expect(await readGitHubPrReview(raw, headers, config)).toBeNull();
    }
  });
});

describe('WCAG text contrast', () => {
  const pair = { id: 'body', foreground: '#777', background: '#fff', sizePx: 16 };
  it('境界値を丸めず、CSS px の通常・大きな文字の閾値を使う', () => {
    const result = checkTextContrast(pair);
    expect(result.ratio.toFixed(1)).toBe('4.5');
    expect(result.passes).toBe(false);
    expect(checkTextContrast({ ...pair, bold: true, sizePx: 14 * 96 / 72 })).toMatchObject({ minimum: 3, passes: true });
    expect(checkTextContrast({ ...pair, bold: true, sizePx: 18.66 })).toMatchObject({ minimum: 4.5, passes: false });
  });

  it('透過背景を下地と合成し、透過色の下地が不明なら拒否する', () => {
    const translucent = { ...pair, foreground: '#000', background: '#fff0' };
    expect(checkTextContrast({ ...translucent, canvas: '#fff' })).toMatchObject({ ratio: 21, passes: true });
    expect(checkTextContrast({ ...translucent, canvas: '#000' })).toMatchObject({ ratio: 1, passes: false });
    expect(() => checkTextContrast(translucent)).toThrow(/opaque canvas/);
  });
});
