import { DatabaseSync } from 'node:sqlite';
import { ConcurrencyError, EVENT_STORE_SQL, eventStore, type StoredEvent } from './eventStore';

const db = new DatabaseSync(':memory:');
db.exec(EVENT_STORE_SQL);
db.exec('CREATE TABLE balances (account TEXT PRIMARY KEY, amount INTEGER NOT NULL)'); // 参照用の表(プロジェクション)
const store = eventStore(db, { snapshotEvery: 50 });

// 状態 = イベントを順に適用した結果(reducer は副作用なし)
type Account = { balance: number; closed: boolean };
const reduce = (s: Account, e: StoredEvent): Account =>
  e.type === 'Deposited' ? { ...s, balance: s.balance + (e.data as { amount: number }).amount }
  : e.type === 'Withdrawn' ? { ...s, balance: s.balance - (e.data as { amount: number }).amount } : e.type === 'Closed' ? { ...s, closed: true } : s;

// コマンド: 状態を読み、ルールを確認し、読んだ版を指定して追記する(同時に別の人が追記していたら衝突)
function withdraw(id: string, amount: number, requestId: string) {
  const { state, version } = store.load(id, reduce, { balance: 0, closed: false });
  if (state.closed || state.balance < amount) throw new Error('残高不足または解約済み');
  return store.append(id, version, [{ type: 'Withdrawn', data: { amount } }], { idempotencyKey: requestId }); // 再送されても 1 回だけ
}
store.append('acct-1', 0, [{ type: 'Deposited', data: { amount: 1000 } }]);
console.log(withdraw('acct-1', 300, 'req-1'), withdraw('acct-1', 300, 'req-1').replayed); // 2 回目は replayed: true
try { store.append('acct-1', 1, [{ type: 'Deposited', data: { amount: 1 } }]); } catch (e) { console.log(e instanceof ConcurrencyError); } // 古い版 → 衝突

// 参照用の表を最新にする(何度呼んでも二重に反映されない)
store.project('balances', (e) => {
  const d = (e.data as { amount?: number }).amount ?? 0;
  if (e.type === 'Deposited' || e.type === 'Withdrawn') db.prepare('INSERT INTO balances (account, amount) VALUES (?, ?) ON CONFLICT (account) DO UPDATE SET amount = amount + excluded.amount').run(e.streamId, e.type === 'Deposited' ? d : -d);
});
