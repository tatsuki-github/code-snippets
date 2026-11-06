import { DatabaseSync } from 'node:sqlite';
import { appendEvent, EVENT_LOG_SQL, verifyChain } from './hashChain';

const db = new DatabaseSync(':memory:');
db.exec(EVENT_LOG_SQL);

// 書き込みは業務処理と同じトランザクションで（BEGIN IMMEDIATE）。時刻は DB の now ではなくアプリが渡す
db.exec('BEGIN IMMEDIATE');
appendEvent(db, 'tenant-a', { at: '2030-04-10T03:00:00.000Z', actor: 'user:1', type: 'run.executed', subject: 'case-1#1', payload: { overall: 'Passed' } });
const anchor = appendEvent(db, 'tenant-a', { at: '2030-04-10T03:01:00.000Z', actor: 'user:2', type: 'submission.accepted', subject: 'case-1#1', payload: { decision: 'Allow' } });
db.exec('COMMIT');

// anchor（seq とハッシュ）は DB の外（別システム・別アカウントの保管先）に定期的に保存する
console.log(verifyChain(db, 'tenant-a')); // { ok: true, count: 2, head: {...} }
console.log(verifyChain(db, 'tenant-a', { anchor })); // 保管したアンカーと一致するか（末尾の切り詰め・全行の作り直しを検知）
