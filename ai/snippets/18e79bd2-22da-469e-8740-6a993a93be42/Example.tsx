import { useState } from "react";
import { Sidebar } from "./Sidebar";

export default function Demo() {
  const [page, setPage] = useState("dashboard");
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="h-80 overflow-hidden rounded-xl border border-slate-200">
      <Sidebar
        value={page}
        onChange={setPage}
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed(!collapsed)}
        header="Acme"
        groups={[
          { items: [{ value: "dashboard", label: "ダッシュボード", icon: "📊" }, { value: "inbox", label: "受信箱", icon: "📥", badge: 4 }] },
          { heading: "管理", items: [{ value: "users", label: "ユーザー", icon: "👥" }, { value: "settings", label: "設定", icon: "⚙️" }] },
        ]}
      />
    </div>
  );
}
