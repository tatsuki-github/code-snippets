import { describe, expect, it } from 'vitest';
import { resumeWorkflowCheckpoint } from './workflowReplayCheckpoint';

const sha = (c: string) => `sha256:${c.repeat(64)}`;
const HEX: Record<string, string> = { fetch: 'a', parse: 'b', enrich: 'c', report: 'd', ghost: 'e', a: '1' }; // 処理ごとの 16 進 1 文字（digest の元）
const steps = [
  { id: 'fetch', needs: [] },
  { id: 'parse', needs: ['fetch'] },
  { id: 'enrich', needs: ['parse'] },
  { id: 'report', needs: ['parse', 'enrich'] },
];
const saved = (...ids: string[]) => ({ definition: 'v1', completed: ids.map((id) => ({ id, attempt: 1, digest: sha(HEX[id]!) })) });
const verified = (...ids: string[]) => new Map(ids.map((id) => [id, sha(HEX[id]!)]));

describe('resumeWorkflowCheckpoint（途中から再開する）', () => {
  it('完了済みを再利用し、残りと「いま動かせる」処理を依存順に返す', () => {
    const r = resumeWorkflowCheckpoint(steps, 'v1', saved('fetch', 'parse'), verified('fetch', 'parse'));
    expect(r.reuse.map((x) => x.id)).toEqual(['fetch', 'parse']);
    expect(r.remaining).toEqual(['enrich', 'report']);
    expect(r.ready).toEqual(['enrich']); // report は enrich を待つ
  });
  it('何も完了していなければ、依存のない処理から。全部完了なら残りなし', () => {
    expect(resumeWorkflowCheckpoint(steps, 'v1', saved(), verified())).toMatchObject({ reuse: [], remaining: ['fetch', 'parse', 'enrich', 'report'], ready: ['fetch'] });
    const all = resumeWorkflowCheckpoint(steps, 'v1', saved('fetch', 'parse', 'enrich', 'report'), verified('fetch', 'parse', 'enrich', 'report'));
    expect(all.remaining).toEqual([]);
    expect(all.ready).toEqual([]);
  });
  it('並列に動かせる処理は ready に複数並ぶ', () => {
    const fan = [{ id: 'a', needs: [] }, { id: 'b', needs: ['a'] }, { id: 'c', needs: ['a'] }, { id: 'd', needs: ['b', 'c'] }];
    const r = resumeWorkflowCheckpoint(fan, 'v1', saved('a'), verified('a'));
    expect(r.ready.sort()).toEqual(['b', 'c']);
  });
  it('定義のバージョンが違う（フローが書き換わった）チェックポイントは TypeError', () => {
    expect(() => resumeWorkflowCheckpoint(steps, 'v2', saved('fetch'), verified('fetch'))).toThrow(TypeError);
    expect(() => resumeWorkflowCheckpoint(steps, '', saved('fetch'), verified('fetch'))).toThrow(TypeError);
  });
  it('成果物の digest が検証できない・食い違う（改ざん・欠損）チェックポイントは再利用しない（TypeError）', () => {
    expect(() => resumeWorkflowCheckpoint(steps, 'v1', saved('fetch'), new Map())).toThrow(TypeError);
    expect(() => resumeWorkflowCheckpoint(steps, 'v1', saved('fetch'), new Map([['fetch', sha('z')]]))).toThrow(TypeError);
  });
  it('依存が未完了なのに下流が完了扱い・未知の処理・重複・不正な digest や attempt は TypeError', () => {
    expect(() => resumeWorkflowCheckpoint(steps, 'v1', saved('enrich'), verified('enrich'))).toThrow(TypeError); // parse が未完了
    expect(() => resumeWorkflowCheckpoint(steps, 'v1', saved('ghost'), verified('ghost'))).toThrow(TypeError);
    expect(() => resumeWorkflowCheckpoint(steps, 'v1', saved('fetch', 'fetch'), verified('fetch'))).toThrow(TypeError);
    expect(() => resumeWorkflowCheckpoint(steps, 'v1', { definition: 'v1', completed: [{ id: 'fetch', attempt: 1, digest: 'sha256:abc' }] }, new Map([['fetch', 'sha256:abc']]))).toThrow(TypeError);
    expect(() => resumeWorkflowCheckpoint(steps, 'v1', { definition: 'v1', completed: [{ id: 'fetch', attempt: 0, digest: sha('a') }] }, verified('fetch'))).toThrow(TypeError);
  });
});
