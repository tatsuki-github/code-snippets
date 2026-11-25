/**
 * SpeedDial — 押すと関連アクションが扇状（縦・横）に展開するフローティングボタン
 *
 * 設計参考: Material UI SpeedDial, Vuetify v-speed-dial, Ant Design FloatButton.Group
 * - クリック・Enter で開閉、ホバーで開く（openOnHover）。Esc で閉じてメインボタンへ復帰
 * - 開いたら最初のアクションへフォーカス。↑↓（横向きは ←→）でアクション間を移動
 * - 各アクションのラベルはツールチップ風に常時表示（タッチ端末ではホバーできないため）
 * - 外側クリックで閉じる。固定配置は利用側で className（fixed bottom-6 right-6 など）を渡す
 */

import { KeyboardEvent, ReactNode, useEffect, useId, useRef, useState } from "react";

export interface SpeedDialAction {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
}

interface SpeedDialProps {
  actions: SpeedDialAction[];
  /** メインボタンの読み上げ名 */
  label?: string;
  icon?: ReactNode;
  direction?: "up" | "down" | "left" | "right";
  openOnHover?: boolean;
  className?: string;
}

const LAYOUT = {
  up: { wrap: "flex-col-reverse", list: "flex-col-reverse mb-3", label: "right-full mr-3" },
  down: { wrap: "flex-col", list: "flex-col mt-3", label: "right-full mr-3" },
  left: { wrap: "flex-row-reverse", list: "flex-row-reverse mr-3", label: "bottom-full mb-2" },
  right: { wrap: "flex-row", list: "flex-row ml-3", label: "bottom-full mb-2" },
} as const;

export function SpeedDial({ actions, label = "アクション", icon = "+", direction = "up", openOnHover = true, className = "" }: SpeedDialProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLButtonElement>(null);
  const actionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const focusFirst = useRef(false);
  const layout = LAYOUT[direction];
  const vertical = direction === "up" || direction === "down";

  useEffect(() => {
    if (open && focusFirst.current) actionRefs.current[0]?.focus();
    focusFirst.current = false;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "Escape" && open) {
      setOpen(false);
      mainRef.current?.focus();
      e.preventDefault();
      return;
    }
    const pos = actionRefs.current.indexOf(document.activeElement as HTMLButtonElement);
    if (pos < 0) return;
    // 「メインボタンから遠ざかる向き」を次へとする
    const away = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" }[direction];
    const toward = { up: "ArrowDown", down: "ArrowUp", left: "ArrowRight", right: "ArrowLeft" }[direction];
    if (e.key === away) actionRefs.current[Math.min(pos + 1, actions.length - 1)]?.focus();
    else if (e.key === toward) (pos === 0 ? mainRef.current : actionRefs.current[pos - 1])?.focus();
    else return;
    e.preventDefault();
  }

  return (
    <div
      ref={rootRef}
      onKeyDown={onKeyDown}
      onMouseEnter={() => openOnHover && setOpen(true)}
      onMouseLeave={() => openOnHover && setOpen(false)}
      className={["inline-flex items-center", layout.wrap, className].join(" ")}
    >
      <button
        ref={mainRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !open) focusFirst.current = true;
        }}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-2xl text-white shadow-lg outline-none hover:bg-blue-700 focus-visible:ring-4 focus-visible:ring-blue-300"
      >
        <span aria-hidden className={["transition-transform", open ? "rotate-45" : ""].join(" ")}>
          {icon}
        </span>
      </button>
      <div id={id} role="menu" aria-label={label} aria-orientation={vertical ? "vertical" : "horizontal"} hidden={!open} className={["gap-3", open ? "flex" : "", layout.list].join(" ")}>
        {actions.map((a, i) => (
          <div key={a.label} className="relative flex items-center justify-center">
            <button
              ref={(el) => {
                actionRefs.current[i] = el;
              }}
              type="button"
              role="menuitem"
              aria-label={a.label}
              onClick={() => {
                a.onSelect();
                setOpen(false);
                mainRef.current?.focus();
              }}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <span aria-hidden>{a.icon}</span>
            </button>
            <span aria-hidden className={["pointer-events-none absolute whitespace-nowrap rounded bg-slate-800 px-2 py-0.5 text-xs text-white", layout.label].join(" ")}>
              {a.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
