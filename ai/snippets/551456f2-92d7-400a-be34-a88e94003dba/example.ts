import { around, leaderboard, playMatch } from './eloLeaderboard';

const r = playMatch({ rating: 1500, games: 50 }, { rating: 1700, games: 50 }, 1); // 格上に勝つ
console.log(r.deltaA, r.deltaB); // +15 / -15 前後

const board = leaderboard([{ id: 'a', score: 90, achievedAt: 3 }, { id: 'b', score: 90, achievedAt: 1 }, { id: 'c', score: 70 }, { id: 'd', score: 50 }]);
console.log(board.map((e) => `${e.rank}位 ${e.id}`)); // 1位 b, 1位 a, 3位 c, 4位 d
console.log(around(board, 'c', 1).map((e) => e.id));
