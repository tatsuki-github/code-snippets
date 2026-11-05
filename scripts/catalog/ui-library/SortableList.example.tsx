import { useState } from "react";
import { SortableList } from "./SortableList";

export default function Demo() {
  const [tasks, setTasks] = useState(["要件を整理する", "画面を設計する", "実装する", "テストする"]);

  return (
    <div className="max-w-sm space-y-2">
      <SortableList items={tasks} getKey={(t) => t} renderItem={(t, i) => `${i + 1}. ${t}`} onReorder={setTasks} />
      <p className="text-xs text-slate-500">ドラッグ、またはハンドルで Alt+↑↓ で並べ替え</p>
    </div>
  );
}
