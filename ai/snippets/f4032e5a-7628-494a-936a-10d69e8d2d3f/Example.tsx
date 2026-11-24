import { useState } from "react";
import { KanbanBoard, type KanbanCard } from "./KanbanBoard";

type Task = KanbanCard & { assignee: string };

const columns = [
  { id: "todo", title: "未着手" },
  { id: "doing", title: "対応中", limit: 2 },
  { id: "review", title: "レビュー待ち" },
  { id: "done", title: "完了" },
];

export default function Demo() {
  const [cards, setCards] = useState<Task[]>([
    { id: "t1", columnId: "todo", title: "見積書の PDF 出力", assignee: "佐藤" },
    { id: "t2", columnId: "todo", title: "請求一覧の絞り込み", assignee: "鈴木" },
    { id: "t3", columnId: "doing", title: "ログイン画面の多要素認証", assignee: "高橋" },
    { id: "t4", columnId: "review", title: "CSV 取り込みの文字コード判定", assignee: "田中" },
  ]);
  return (
    <KanbanBoard
      columns={columns}
      cards={cards}
      onChange={(next) => setCards(next)}
      renderCard={(c) => (
        <>
          <p className="font-medium">{c.title}</p>
          <p className="mt-1 text-xs text-slate-500">担当: {c.assignee}</p>
        </>
      )}
    />
  );
}
