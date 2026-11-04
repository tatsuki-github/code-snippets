/**
 * Collapsible — 単一パネルの展開 / 折りたたみ
 *
 * 設計原則（Refactoring UI）:
 * - Accordion と異なり独立したシンプルな展開パネル
 * - grid-rows trick で高さのアニメーション（max-height より滑らか）
 * - アクセシビリティ: aria-expanded + aria-controls
 */

import { ReactNode, useId, useState } from "react";

interface CollapsibleProps {
  /** ReactNode か、isOpen を受け取るrender prop のどちらでも渡せる */
  trigger: ReactNode | ((isOpen: boolean) => ReactNode);
  children: ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

export function Collapsible({
  trigger,
  children,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  className = "",
}: CollapsibleProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const contentId = useId();
  const triggerId = useId();

  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;

  const toggle = () => {
    const next = !isOpen;
    setInternalOpen(next);
    onOpenChange?.(next);
  };

  const triggerContent =
    typeof trigger === "function" ? trigger(isOpen) : trigger;

  return (
    <div className={className || undefined}>
      <div
        role="button"
        id={triggerId}
        onClick={toggle}
        aria-expanded={isOpen}
        aria-controls={contentId}
        className="cursor-pointer select-none"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle();
          }
        }}
      >
        {triggerContent}
      </div>

      <div
        id={contentId}
        role="region"
        aria-labelledby={triggerId}
        className={[
          "grid transition-all duration-300 ease-in-out",
          isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        ].join(" ")}
      >
        <div className="overflow-hidden">{children}</div>
      </div>
    </div>
  );
}

// ヘルパー: シンプルな矢印付きトリガー
interface CollapsibleTriggerProps {
  label: string;
  isOpen?: boolean;
  className?: string;
}

export function CollapsibleTrigger({
  label,
  isOpen = false,
  className = "",
}: CollapsibleTriggerProps) {
  return (
    <div
      className={[
        "flex items-center justify-between rounded-lg px-4 py-3",
        "border border-slate-200 bg-white hover:bg-slate-50 transition-colors",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <span className="text-sm font-medium text-slate-800">{label}</span>
      <svg
        className={[
          "h-4 w-4 text-slate-500 transition-transform duration-200",
          isOpen ? "rotate-180" : "",
        ].join(" ")}
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M19 9l-7 7-7-7"
        />
      </svg>
    </div>
  );
}

// 使用例（非制御・render prop でトリガーに isOpen を自動伝播）:
// <Collapsible
//   defaultOpen={false}
//   trigger={(isOpen) => <CollapsibleTrigger label="詳細を表示" isOpen={isOpen} />}
// >
//   <div className="mt-2 rounded-lg border border-slate-200 p-4 text-sm text-slate-600">
//     展開されたコンテンツ
//   </div>
// </Collapsible>
//
// 使用例（制御）:
// <Collapsible
//   open={isOpen}
//   onOpenChange={setIsOpen}
//   trigger={(o) => <CollapsibleTrigger label="フィルター" isOpen={o} />}
// >
//   <div className="pt-3">...</div>
// </Collapsible>
