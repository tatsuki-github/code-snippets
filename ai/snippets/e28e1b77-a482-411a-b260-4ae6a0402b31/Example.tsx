import { useState } from "react";
import { Burger } from "./Burger";

export default function Demo() {
  const [opened, setOpened] = useState(false);
  return (
    <div className="max-w-sm overflow-hidden rounded-lg border border-slate-200 text-sm">
      <header className="flex items-center justify-between bg-white px-3 py-2">
        <span className="font-semibold text-slate-800">サンプル株式会社</span>
        <Burger
          opened={opened}
          onClick={() => setOpened((v) => !v)}
          aria-controls="burger-demo-menu"
        />
      </header>
      <nav
        id="burger-demo-menu"
        hidden={!opened}
        aria-label="メインメニュー"
        className="border-t border-slate-200 bg-slate-50"
      >
        <ul className="divide-y divide-slate-200">
          {["ホーム", "サービス", "料金", "お問い合わせ"].map((label) => (
            <li key={label}>
              <a
                href="#burger-demo-menu"
                className="block px-4 py-2 text-slate-700 hover:bg-white"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="flex items-center gap-3 bg-slate-900 px-3 py-2 text-white">
        <Burger
          opened={opened}
          onClick={() => setOpened((v) => !v)}
          color="#fff"
          size={28}
          lineSize={3}
          transitionDuration={400}
          className="hover:bg-white/10"
          aria-label="メニュー（大きめ）"
        />
        <span className="text-xs text-slate-300">
          色・太さ・速さも変えられます
        </span>
      </div>
    </div>
  );
}
