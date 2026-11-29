import { addCard, columnStats, moveCard, type Board } from "./kanbanBoard";

let board: Board = {
  columns: [
    {
      id: "todo",
      title: "未着手",
      cards: [
        { id: "a", title: "設計" },
        { id: "b", title: "実装" },
      ],
    },
    {
      id: "doing",
      title: "作業中",
      wipLimit: 2,
      cards: [{ id: "c", title: "レビュー" }],
    },
    { id: "done", title: "完了", cards: [] },
  ],
};
board = moveCard(board, "a", "doing", 0).board; // 未着手 → 作業中の先頭へ
console.log(columnStats(board)); // 作業中は 2/2（full）
try {
  moveCard(board, "b", "doing", 0); // WIP リミット超過 → 例外
} catch (e) {
  console.log((e as Error).message);
}
board = addCard(board, "todo", { id: "d", title: "調査" });
