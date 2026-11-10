export type ChessGame = { round: number; white: string; black: string; result: '1-0' | '0-1' | '1/2-1/2' };
export type ChessStanding = { rank: number; player: string; points: number; sonnebornBerger: number; played: number };

/** 対局済みの棋譜結果だけを集計する。勝 1、引き分け 0.5。同点は対戦相手の得点×獲得点の合計で比較する。 */
export function rankChessGames(players: readonly string[], games: readonly ChessGame[]): ChessStanding[] {
  if (!Array.isArray(players) || players.length === 0 || !Array.isArray(games)) throw new TypeError('選手と対局の配列が必要です');
  const totals = new Map<string, { player: string; points2: number; played: number; tie4: number }>();
  for (const player of players) {
    if (typeof player !== 'string' || !player.trim() || totals.has(player)) throw new TypeError('選手 ID が不正または重複しています');
    totals.set(player, { player, points2: 0, played: 0, tie4: 0 });
  }
  const rounds = new Map<number, Set<string>>();
  const results = [];
  for (const game of games) {
    const white = totals.get(game?.white);
    const black = totals.get(game?.black);
    if (!white || !black || white === black) throw new TypeError('対局選手が不正です');
    if (!Number.isSafeInteger(game.round) || game.round < 1) throw new TypeError('ラウンド番号が不正です');
    const paired = rounds.get(game.round) ?? new Set<string>();
    if (paired.has(game.white) || paired.has(game.black)) throw new RangeError('同じラウンドに選手の対局が重複しています');
    if (!['1-0', '0-1', '1/2-1/2'].includes(game.result)) throw new TypeError('対局結果が不正です');
    paired.add(game.white);
    paired.add(game.black);
    rounds.set(game.round, paired);
    const whitePoints = game.result === '1-0' ? 2 : game.result === '0-1' ? 0 : 1;
    const blackPoints = 2 - whitePoints;
    white.points2 += whitePoints;
    black.points2 += blackPoints;
    white.played++;
    black.played++;
    results.push({ white, black, whitePoints, blackPoints });
  }
  for (const { white, black, whitePoints, blackPoints } of results) {
    white.tie4 += black.points2 * whitePoints;
    black.tie4 += white.points2 * blackPoints;
  }
  const sorted = [...totals.values()].sort((a, b) => b.points2 - a.points2 || b.tie4 - a.tie4 || (a.player < b.player ? -1 : 1));
  let rank = 1;
  return sorted.map((row, index) => {
    const previous = sorted[index - 1];
    if (previous && (row.points2 !== previous.points2 || row.tie4 !== previous.tie4)) rank = index + 1;
    return { rank, player: row.player, points: row.points2 / 2, sonnebornBerger: row.tie4 / 4, played: row.played };
  });
}
