import { useState } from "react";
import { Dock, FloatingDock, type DockItem } from "./Dock";

const icon = (d: string) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);

const base = [
  {
    id: "home",
    label: "ホーム",
    icon: icon("M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"),
  },
  {
    id: "search",
    label: "検索",
    icon: icon("M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3"),
  },
  { id: "mail", label: "メール", icon: icon("M4 5h16v14H4zM4 6l8 7 8-7") },
  {
    id: "calendar",
    label: "カレンダー",
    icon: icon("M4 5h16v15H4zM4 10h16M8 3v4M16 3v4"),
  },
  {
    id: "settings",
    label: "設定",
    icon: icon(
      "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12h2M3 12h2M12 3v2M12 19v2",
    ),
  },
];

export default function Demo() {
  const [current, setCurrent] = useState("home");
  const items: DockItem[] = base.map((b) => ({
    ...b,
    active: b.id === current,
    onClick: () => setCurrent(b.id),
  }));
  return (
    <div className="space-y-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 p-10">
      <p className="text-sm text-slate-600">
        選択中: {base.find((b) => b.id === current)?.label}
      </p>
      <div className="flex justify-center">
        <Dock items={items} aria-label="アプリ" />
      </div>
      <div className="flex justify-center">
        <FloatingDock items={items} aria-label="アプリ（フローティング）" />
      </div>
    </div>
  );
}
