import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { buildApp } from '../src/app';
import { hashPassword } from '../src/lib/passwordHash';
import { createTestClient, type TestClient } from '../src/lib/apiTestKit';

export const PW = 'correct horse battery';
export const STEPS = [
  { id: 'qc', needs: [] },
  { id: 'align', needs: ['qc'], retries: 2 },
  { id: 'call', needs: ['align'], retries: 1 },
  { id: 'annotate', needs: ['call'] },
];
export const resultsFor = (ids: string[]) => ids.map((sampleId) => ({ sampleId, summary: { variants: 12, coverage: 31.5 } }));

export async function world(o: { start?: string; leaseMs?: number } = {}) {
  let t = new Date(o.start ?? '2026-11-09T01:00:00Z');
  const clock = { get: () => t, advance: (ms: number) => { t = new Date(t.getTime() + ms); } };
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(import.meta.dirname, '../db', f), 'utf8'));
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), cipherKey: randomBytes(32).toString('base64'), indexSecret: 'index-secret-for-tests-0001', accessTtlSec: 365 * 24 * 3600, now: () => t, leaseMs: o.leaseMs ?? 60_000, log: () => {} });
  const client = () => createTestClient(built.app);
  const login = async (email: string): Promise<TestClient> => {
    const c = client();
    const r = await c.post('/api/auth/login', { email, password: PW });
    if (r.status !== 200) throw new Error(`login failed ${r.status}`);
    c.setToken(r.body.accessToken);
    return c;
  };
  const users: [string, 'admin' | 'tech' | 'reviewer' | 'worker'][] = [['admin@lab.example.com', 'admin'], ['tech@lab.example.com', 'tech'], ['rev@lab.example.com', 'reviewer'], ['w1@lab.example.com', 'worker'], ['tech2@lab.example.com', 'tech']];
  for (const [email, role] of users) built.users.createWithRole(email, await hashPassword(PW), role);
  const [admin, tech, rev, worker, tech2] = await Promise.all(users.map(([e]) => login(e)));
  const c = { admin: admin!, tech: tech!, rev: rev!, worker: worker!, tech2: tech2! };

  const pipeline = async (steps = STEPS) => (await c.admin.post('/api/pipelines', { name: 'wgs', steps, params: { aligner: 'bwa', minMapq: 20 } })).body.id as string;
  const plate = async (name = `P-${Math.random().toString(36).slice(2, 8)}`, format: 96 | 384 = 96) => (await c.tech.post('/api/plates', { name, format })).body.id as string;
  const sample = async (subject = `被検者-${Math.random().toString(36).slice(2, 8)}`, kind = 'blood') => (await c.tech.post('/api/samples', { subject, kind })).body.id as string;
  /** 検体を受付してプレートの順番どおりに配置する。 */
  const placed = async (plateId: string, n: number) => {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const id = await sample();
      const r = await c.tech.post(`/api/samples/${id}/place`, { plateId, well: `${String.fromCharCode(65 + (i % 8))}${Math.floor(i / 8) + 1}` });
      if (r.status !== 200) throw new Error(`place ${r.status} ${JSON.stringify(r.body)}`);
      ids.push(id);
    }
    return ids;
  };
  const startRun = async (n = 2, genome = 'GRCh38') => {
    const pl = await plate(); const ids = await placed(pl, n); const pid = await pipeline();
    const r = await c.tech.post('/api/runs', { pipelineId: pid, plateId: pl, referenceGenome: genome });
    if (r.status !== 201) throw new Error(`run ${r.status} ${JSON.stringify(r.body)}`);
    return { runId: r.body.id as string, number: r.body.number as string, ids, plateId: pl, pipelineId: pid };
  };
  const claim = async (name = 'w1') => (await c.worker.post('/api/worker/claim', { worker: name })).body.task as { runId: string; stepId: string; attempt: number; leaseUntil: number } | null;
  const finish = (task: { runId: string; stepId: string }, body: Record<string, unknown> = {}, name = 'w1') => c.worker.post('/api/worker/complete', { worker: name, runId: task.runId, stepId: task.stepId, outcome: 'succeeded', ...body });
  /** 全ステップを成功させて実行を完了させる。 */
  const runToEnd = async (runId: string, ids: string[]) => {
    for (let i = 0; i < 20; i++) {
      const task = await claim();
      if (!task) break;
      const last = task.stepId === 'annotate';
      const r = await finish(task, last ? { results: resultsFor(ids) } : {});
      if (r.status !== 200) throw new Error(`complete ${r.status} ${JSON.stringify(r.body)}`);
    }
  };
  const userId = (email: string) => (db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number }).id;
  return { db, ...built, client, login, c, clock, pipeline, plate, sample, placed, startRun, claim, finish, runToEnd, userId };
}
export type World = Awaited<ReturnType<typeof world>>;
