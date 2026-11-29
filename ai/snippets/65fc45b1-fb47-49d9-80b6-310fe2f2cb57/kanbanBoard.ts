// カンバンボードの状態操作（画面に依存しない純粋関数）: 列の間・列の中でカードを動かし、
// 仕掛かり数の上限（WIP リミット）を守り、動かした結果の新しい盤面を返す。元の盤面は変更しない。自己完結。

export interface Card {
  id: string;
  title: string;
}

export interface Column {
  id: string;
  title: string;
  /** 仕掛かり数の上限（なければ無制限） */
  wipLimit?: number;
  cards: readonly Card[];
}

export interface Board {
  columns: readonly Column[];
}

export class KanbanError extends Error {}

function findCard(
  board: Board,
  cardId: string,
): { colIndex: number; cardIndex: number } {
  for (let c = 0; c < board.columns.length; c++) {
    const i = board.columns[c]!.cards.findIndex((card) => card.id === cardId);
    if (i >= 0) return { colIndex: c, cardIndex: i };
  }
  throw new KanbanError(`カードが見つかりません: ${cardId}`);
}

export interface MoveOptions {
  /** WIP リミットを超える移動を許すか（既定 false = 拒否） */
  allowOverWip?: boolean;
}

export interface MoveResult {
  board: Board;
  /** WIP リミットを超えた列（allowOverWip で超過を許した場合） */
  overWip: string[];
}

/** カードを toColumnId の index 番目（0 始まり。範囲外は末尾）へ動かす。同じ列の中の並べ替えも同じ関数で行う。 */
export function moveCard(
  board: Board,
  cardId: string,
  toColumnId: string,
  index: number,
  opts: MoveOptions = {},
): MoveResult {
  const from = findCard(board, cardId);
  const toCol = board.columns.findIndex((c) => c.id === toColumnId);
  if (toCol < 0) throw new KanbanError(`列が見つかりません: ${toColumnId}`);
  if (!Number.isInteger(index) || index < 0)
    throw new KanbanError("index は 0 以上の整数");
  const card = board.columns[from.colIndex]!.cards[from.cardIndex]!;
  const sameColumn = from.colIndex === toCol;
  const target = board.columns[toCol]!;
  const after = sameColumn ? target.cards.length : target.cards.length + 1;
  const overWip: string[] = [];
  if (target.wipLimit !== undefined && after > target.wipLimit && !sameColumn) {
    if (!opts.allowOverWip)
      throw new KanbanError(
        `WIP リミット（${target.wipLimit}）を超えます: ${target.title}`,
      );
    overWip.push(target.id);
  }
  const columns = board.columns.map((c, ci) => {
    let cards = c.cards;
    if (ci === from.colIndex) cards = cards.filter((x) => x.id !== cardId);
    if (ci === toCol) {
      const next = [...cards];
      next.splice(Math.min(index, next.length), 0, card);
      cards = next;
    }
    return ci === from.colIndex || ci === toCol ? { ...c, cards } : c;
  });
  return { board: { columns }, overWip };
}

/** 列ごとの件数と、WIP リミットの状態（上限に達した・超えた） */
export function columnStats(
  board: Board,
): {
  id: string;
  count: number;
  limit: number | null;
  state: "ok" | "full" | "over";
}[] {
  return board.columns.map((c) => {
    const limit = c.wipLimit ?? null;
    const count = c.cards.length;
    return {
      id: c.id,
      count,
      limit,
      state:
        limit === null || count < limit
          ? "ok"
          : count === limit
            ? "full"
            : "over",
    };
  });
}

/** カードを追加する（列の末尾または index）。WIP リミットを超えるなら拒否。 */
export function addCard(
  board: Board,
  columnId: string,
  card: Card,
  index?: number,
): Board {
  if (board.columns.some((c) => c.cards.some((x) => x.id === card.id)))
    throw new KanbanError(`カード ID が重複しています: ${card.id}`);
  const ci = board.columns.findIndex((c) => c.id === columnId);
  if (ci < 0) throw new KanbanError(`列が見つかりません: ${columnId}`);
  const col = board.columns[ci]!;
  if (col.wipLimit !== undefined && col.cards.length + 1 > col.wipLimit)
    throw new KanbanError(
      `WIP リミット（${col.wipLimit}）を超えます: ${col.title}`,
    );
  const cards = [...col.cards];
  cards.splice(
    index === undefined
      ? cards.length
      : Math.min(Math.max(0, index), cards.length),
    0,
    card,
  );
  return {
    columns: board.columns.map((c, i) => (i === ci ? { ...col, cards } : c)),
  };
}

export function removeCard(board: Board, cardId: string): Board {
  const { colIndex } = findCard(board, cardId);
  return {
    columns: board.columns.map((c, i) =>
      i === colIndex
        ? { ...c, cards: c.cards.filter((x) => x.id !== cardId) }
        : c,
    ),
  };
}
