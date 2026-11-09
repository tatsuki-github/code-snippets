import { ORDINARY, SPECIAL, tally } from './quorumVote';

// 10 戸(専有面積比の議決権)。書面・委任状・出席のどれも出席に数える
const members = Array.from({ length: 10 }, (_, i) => ({ id: `${101 + i}`, votes: 50 + i }));
const ballots = [
  { memberId: '101', how: 'attend' as const, vote: 'for' as const },
  { memberId: '102', how: 'written' as const, vote: 'for' as const },
  { memberId: '103', how: 'proxy' as const, vote: 'for' as const },
  { memberId: '104', how: 'written' as const, vote: 'against' as const },
  { memberId: '105', how: 'attend' as const, vote: 'abstain' as const },
];
console.log(tally(members, ballots, ORDINARY).passed); // 5/10 出席 → 定足数 OK、賛成 3/5 → 可決
console.log(tally(members, ballots, SPECIAL).passed); // 全員の 3/4 に届かない → 否決
