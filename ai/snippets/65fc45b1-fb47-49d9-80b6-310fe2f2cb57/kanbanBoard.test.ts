import { describe, expect, it } from "vitest";
import {
  KanbanError,
  addCard,
  columnStats,
  moveCard,
  removeCard,
  type Board,
} from "./kanbanBoard";

const board = (): Board => ({
  columns: [
    {
      id: "todo",
      title: "未着手",
      cards: [
        { id: "a", title: "A" },
        { id: "b", title: "B" },
        { id: "c", title: "C" },
      ],
    },
    {
      id: "doing",
      title: "作業中",
      wipLimit: 2,
      cards: [{ id: "d", title: "D" }],
    },
    { id: "done", title: "完了", cards: [] },
  ],
});
const ids = (b: Board, col: string) =>
  b.columns.find((c) => c.id === col)!.cards.map((c) => c.id);

describe("kanbanBoard", () => {
  it("別の列の指定位置へ動かし、元の盤面は変更しない", () => {
    const b = board();
    const r = moveCard(b, "b", "doing", 0);
    expect(ids(r.board, "doing")).toEqual(["b", "d"]);
    expect(ids(r.board, "todo")).toEqual(["a", "c"]);
    expect(ids(b, "todo")).toEqual(["a", "b", "c"]);
  });
  it("同じ列の中の並べ替え（WIP リミットは増えないので常に可）", () => {
    expect(ids(moveCard(board(), "a", "todo", 2).board, "todo")).toEqual([
      "b",
      "c",
      "a",
    ]);
    expect(ids(moveCard(board(), "c", "todo", 0).board, "todo")).toEqual([
      "c",
      "a",
      "b",
    ]);
    const full = moveCard(board(), "a", "doing", 1).board; // 作業中 2/2
    expect(ids(moveCard(full, "a", "doing", 0).board, "doing")).toEqual([
      "a",
      "d",
    ]);
  });
  it("範囲外の index は末尾", () => {
    expect(ids(moveCard(board(), "a", "done", 99).board, "done")).toEqual([
      "a",
    ]);
  });
  it("WIP リミットを超える移動は拒否。allowOverWip なら許して超過の列を返す", () => {
    const full = moveCard(board(), "a", "doing", 1).board;
    expect(() => moveCard(full, "b", "doing", 0)).toThrow("WIP");
    const r = moveCard(full, "b", "doing", 0, { allowOverWip: true });
    expect(r.overWip).toEqual(["doing"]);
    expect(columnStats(r.board).find((s) => s.id === "doing")).toMatchObject({
      count: 3,
      limit: 2,
      state: "over",
    });
    expect(columnStats(full).find((s) => s.id === "doing")!.state).toBe("full");
    expect(columnStats(board()).find((s) => s.id === "todo")!.state).toBe("ok");
  });
  it("カードの追加と削除（重複 ID・WIP 超過は拒否）", () => {
    const b = addCard(board(), "done", { id: "z", title: "Z" });
    expect(ids(b, "done")).toEqual(["z"]);
    expect(
      ids(addCard(board(), "todo", { id: "y", title: "Y" }, 1), "todo"),
    ).toEqual(["a", "y", "b", "c"]);
    expect(() => addCard(board(), "todo", { id: "a", title: "dup" })).toThrow(
      "重複",
    );
    expect(() =>
      addCard(moveCard(board(), "a", "doing", 1).board, "doing", {
        id: "q",
        title: "Q",
      }),
    ).toThrow("WIP");
    expect(ids(removeCard(board(), "b"), "todo")).toEqual(["a", "c"]);
  });
  it("存在しないカード・列・不正な index は拒否する", () => {
    expect(() => moveCard(board(), "nope", "todo", 0)).toThrow(KanbanError);
    expect(() => moveCard(board(), "a", "nope", 0)).toThrow(KanbanError);
    expect(() => moveCard(board(), "a", "todo", -1)).toThrow(KanbanError);
    expect(() => removeCard(board(), "nope")).toThrow(KanbanError);
  });
});
