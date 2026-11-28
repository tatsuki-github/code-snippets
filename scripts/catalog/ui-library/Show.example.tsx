import { useState } from "react";
import { For, Show } from "./Show";

interface Member {
  id: number;
  name: string;
  role: string;
}

const ALL: Member[] = [
  { id: 1, name: "山田", role: "管理者" },
  { id: 2, name: "佐藤", role: "編集者" },
  { id: 3, name: "鈴木", role: "閲覧者" },
];

export default function Demo() {
  const [members, setMembers] = useState(ALL);
  const [selected, setSelected] = useState<Member | null>(null);
  return (
    <div className="max-w-sm space-y-4 text-sm text-slate-700">
      <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200">
        <For
          each={members}
          getKey={(m) => m.id}
          fallback={
            <li className="px-3 py-6 text-center text-slate-400">
              メンバーがいません
            </li>
          }
        >
          {(m) => (
            <li className="flex items-center justify-between px-3 py-2">
              <button
                type="button"
                className="text-left hover:underline"
                onClick={() => setSelected(m)}
              >
                {m.name}
              </button>
              <button
                type="button"
                className="text-xs text-red-600"
                onClick={() => {
                  setMembers((list) => list.filter((x) => x.id !== m.id));
                  setSelected((s) => (s?.id === m.id ? null : s));
                }}
              >
                外す
              </button>
            </li>
          )}
        </For>
      </ul>
      <Show
        when={selected}
        fallback={
          <p className="text-slate-400">名前を押すと詳細を表示します</p>
        }
      >
        {(m) => (
          <p className="rounded-md bg-slate-50 px-3 py-2">
            {m.name} さん（{m.role}）
          </p>
        )}
      </Show>
      <Show when={members.length < ALL.length}>
        <button
          type="button"
          className="text-indigo-600 underline"
          onClick={() => setMembers(ALL)}
        >
          元に戻す
        </button>
      </Show>
    </div>
  );
}
