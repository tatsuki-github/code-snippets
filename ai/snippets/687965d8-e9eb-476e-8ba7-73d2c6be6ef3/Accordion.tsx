/**
 * Accordion — 複数パネルの開閉（単一展開 / 複数展開）
 *
 * 設計参考: shadcn/ui Accordion, Material UI Accordion, Vuetify v-expansion-panels
 * - ボタン + region の WAI-ARIA パターン。矢印キーでヘッダー間を移動
 * - 高さアニメーションは grid-rows のトランジションで実装（JS 計測なし）
 */

import { KeyboardEvent, ReactNode, useId, useRef, useState } from "react";

export interface AccordionItem {
  value: string;
  title: ReactNode;
  content: ReactNode;
  disabled?: boolean;
}

interface AccordionProps {
  items: AccordionItem[];
  multiple?: boolean;
  defaultOpen?: string[];
  className?: string;
}

export function Accordion({ items, multiple = false, defaultOpen = [], className = "" }: AccordionProps) {
  const baseId = useId();
  const [open, setOpen] = useState<string[]>(defaultOpen);
  const headers = useRef<(HTMLButtonElement | null)[]>([]);

  function toggle(value: string) {
    setOpen((cur) => (cur.includes(value) ? cur.filter((v) => v !== value) : multiple ? [...cur, value] : [value]));
  }

  function onKeyDown(e: KeyboardEvent, index: number) {
    const enabled = items.map((it, i) => (it.disabled ? -1 : i)).filter((i) => i >= 0);
    const pos = enabled.indexOf(index);
    const target = e.key === "ArrowDown" ? enabled[(pos + 1) % enabled.length] : e.key === "ArrowUp" ? enabled[(pos - 1 + enabled.length) % enabled.length] : e.key === "Home" ? enabled[0] : e.key === "End" ? enabled[enabled.length - 1] : undefined;
    if (target === undefined) return;
    e.preventDefault();
    headers.current[target]?.focus();
  }

  return (
    <div className={["divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white", className].join(" ")}>
      {items.map((item, i) => {
        const isOpen = open.includes(item.value);
        const buttonId = `${baseId}-h-${item.value}`;
        const panelId = `${baseId}-p-${item.value}`;
        return (
          <div key={item.value}>
            <h3>
              <button
                ref={(el) => {
                  headers.current[i] = el;
                }}
                id={buttonId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                disabled={item.disabled}
                onClick={() => toggle(item.value)}
                onKeyDown={(e) => onKeyDown(e, i)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-slate-900 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {item.title}
                <span aria-hidden="true" className={["ml-4 text-slate-400 transition-transform duration-200", isOpen ? "rotate-180" : ""].join(" ")}>
                  ▾
                </span>
              </button>
            </h3>
            <div id={panelId} role="region" aria-labelledby={buttonId} className={["grid transition-[grid-template-rows] duration-200", isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"].join(" ")}>
              {/* 閉じている間は visibility:hidden でフォーカス・読み上げ対象から外す（閉じるアニメーション後に切り替える） */}
              <div
                className="overflow-hidden"
                style={{ visibility: isOpen ? "visible" : "hidden", transition: `visibility 0s linear ${isOpen ? "0s" : "200ms"}` }}
              >
                <div className="px-4 pb-4 text-sm text-slate-600">{item.content}</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
