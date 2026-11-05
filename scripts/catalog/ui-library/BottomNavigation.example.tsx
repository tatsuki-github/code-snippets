import { useState } from "react";
import { BottomNavigation } from "./BottomNavigation";

export default function Demo() {
  const [tab, setTab] = useState("home");

  return (
    <div className="max-w-sm overflow-hidden rounded-xl border border-slate-200">
      <div className="flex h-32 items-center justify-center bg-slate-50 text-sm text-slate-600">現在のタブ: {tab}</div>
      <BottomNavigation
        value={tab}
        onChange={setTab}
        items={[
          { value: "home", label: "ホーム", icon: "🏠" },
          { value: "search", label: "検索", icon: "🔍" },
          { value: "inbox", label: "通知", icon: "🔔", badge: 3 },
          { value: "me", label: "マイページ", icon: "👤" },
        ]}
      />
    </div>
  );
}
