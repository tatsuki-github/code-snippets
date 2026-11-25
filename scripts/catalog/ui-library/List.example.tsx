import { useState } from "react";
import { List } from "./List";

const avatar = (t: string, c: string) => <span className={["flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white", c].join(" ")}>{t}</span>;

export default function Demo() {
  const [selected, setSelected] = useState("u1");
  const [notify, setNotify] = useState(true);
  return (
    <div className="max-w-md overflow-hidden rounded-lg border border-slate-200">
      <List
        aria-label="メンバーと設定"
        sections={[
          {
            subheader: "メンバー",
            items: [
              { id: "u1", primary: "佐藤 花子", secondary: "管理者・営業部", leading: avatar("佐", "bg-pink-500"), selected: selected === "u1", onClick: () => setSelected("u1"), meta: "オンライン" },
              { id: "u2", primary: "鈴木 一郎", secondary: "開発部", leading: avatar("鈴", "bg-sky-500"), selected: selected === "u2", onClick: () => setSelected("u2"), meta: "3 時間前" },
              { id: "u3", primary: "退職者アカウント", secondary: "無効", leading: avatar("退", "bg-slate-400"), disabled: true, onClick: () => {} },
            ],
          },
          {
            subheader: "設定",
            items: [
              {
                id: "s1",
                primary: "メール通知",
                secondary: "承認依頼をメールで受け取る",
                action: (
                  <label className="flex items-center gap-1 text-xs">
                    <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
                    {notify ? "オン" : "オフ"}
                  </label>
                ),
              },
              { id: "s2", primary: "ヘルプセンター", href: "#help", meta: "›" },
            ],
          },
        ]}
      />
    </div>
  );
}
