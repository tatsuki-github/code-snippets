import { TemporaryGrants } from './temporaryGrant';

const grants = new TemporaryGrants({ approvers: (perm) => (perm.startsWith('prod-db') ? ['sre-lead', 'cto'] : ['admin']), maxDurationMs: 4 * 3600_000 });

const req = grants.request('alice', 'prod-db:read', '障害 INC-1234 の調査のため、注文テーブルを確認する', 2 * 3600_000);
grants.approve(req.id, 'sre-lead'); // 本人以外が承認
console.log(grants.isActive('alice', 'prod-db:read')); // true（2 時間だけ）

// 深夜の障害で承認者がつかまらない: 1 時間だけの緊急付与。あとで確認される
const g = grants.breakGlass('bob', 'prod-db:read', '本番停止中のため緊急で調査（INC-1235）');
console.log(grants.pendingReviews().map((r) => r.id), g.endsAt);
