import { defineMachine, TransitionError } from './stateMachine';

type Status = 'draft' | 'submitted' | 'approved' | 'rejected';
type Event = 'submit' | 'approve' | 'reject' | 'withdraw';
type Ctx = { actorRole: 'applicant' | 'approver'; amount: number };

const flow = defineMachine<Status, Event, Ctx>({
  initial: 'draft',
  final: ['approved', 'rejected'],
  transitions: [
    { from: 'draft', event: 'submit', to: 'submitted', guard: (c) => (c.amount > 0 ? true : '金額を入力してください') },
    { from: 'submitted', event: 'approve', to: 'approved', guard: (c) => (c.actorRole === 'approver' ? true : '承認できるのは承認者だけです') },
    { from: 'submitted', event: 'reject', to: 'rejected', guard: (c) => (c.actorRole === 'approver' ? true : '却下できるのは承認者だけです') },
    { from: 'submitted', event: 'withdraw', to: 'draft' },
  ],
});
console.log(flow.validate()); // [] 定義に誤りが無いこと（テストで必ず確認する）
console.log(flow.toMermaid()); // 仕様書に貼れる状態遷移図

console.log(flow.allowedEvents('submitted', { actorRole: 'applicant', amount: 100 })); // ['withdraw']（承認・却下は権限で除かれる）
try {
  flow.next('approved', 'withdraw', { actorRole: 'approver', amount: 100 });
} catch (e) {
  if (e instanceof TransitionError) console.log(e.code, e.message); // final_state: approved は終了した状態のため操作できません
}

// 保存は「いまの状態が from のときだけ」更新して、同時操作の二重承認を防ぐ:
//   UPDATE applications SET status = ? WHERE id = ? AND status = ?   -- 更新件数が 0 なら他の人が先に操作した
