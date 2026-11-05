/**
 * Tabs — 水平タブ（3スタイルバリエーション）
 *
 * 設計原則（Refactoring UI）:
 * - アクティブ状態を底辺ボーダー / Pill 背景 / 下線インジケーターで明示
 * - キーボード操作（矢印キーでタブ移動）でアクセシビリティ確保
 * - ARIA Tabs パターン準拠
 */

import {
  createContext,
  KeyboardEvent,
  ReactNode,
  useContext,
  useId,
  useState,
} from "react";

type TabsVariant = "underline" | "pill" | "boxed";

interface TabItem {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

interface TabsContextValue {
  active: string;
  setActive: (value: string) => void;
  variant: TabsVariant;
  baseId: string;
}

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabsContext() {
  const ctx = useContext(TabsContext);
  if (!ctx) throw new Error("Tabs コンポーネントの内部で使用してください");
  return ctx;
}

// ================================================================
// スタイル定義
// ================================================================

const listStyles: Record<TabsVariant, string> = {
  underline: "border-b border-slate-200",
  pill:      "gap-1 bg-slate-100 rounded-xl p-1",
  boxed:     "border-b border-slate-200",
};

function getTabStyle(variant: TabsVariant, isActive: boolean, isDisabled: boolean): string {
  const base = "inline-flex items-center gap-2 px-4 py-2 text-sm font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-blue-500 whitespace-nowrap";
  const disabled = "opacity-40 cursor-not-allowed";

  if (variant === "underline") {
    return [
      base,
      "-mb-px border-b-2",
      isActive
        ? "border-blue-600 text-blue-600"
        : "border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300",
      isDisabled ? disabled : "cursor-pointer",
    ].join(" ");
  }

  if (variant === "pill") {
    return [
      base,
      "rounded-lg",
      isActive
        ? "bg-white text-slate-900 shadow-sm"
        : "text-slate-500 hover:text-slate-700",
      isDisabled ? disabled : "cursor-pointer",
    ].join(" ");
  }

  // boxed
  return [
    base,
    "-mb-px border border-b-0 rounded-t-lg",
    isActive
      ? "border-slate-200 bg-white text-slate-900"
      : "border-transparent text-slate-500 hover:text-slate-700",
    isDisabled ? disabled : "cursor-pointer",
  ].join(" ");
}

// ================================================================
// コンポーネント
// ================================================================

interface TabsProps {
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  variant?: TabsVariant;
  children: ReactNode;
}

export function Tabs({
  defaultValue,
  value,
  onChange,
  variant = "underline",
  children,
}: TabsProps) {
  const baseId = useId();
  const [internalActive, setInternalActive] = useState(defaultValue ?? "");
  const active = value ?? internalActive;

  function setActive(v: string) {
    if (!value) setInternalActive(v);
    onChange?.(v);
  }

  return (
    <TabsContext.Provider value={{ active, setActive, variant, baseId }}>
      <div>{children}</div>
    </TabsContext.Provider>
  );
}

interface TabListProps {
  tabs: TabItem[];
  className?: string;
}

Tabs.List = function TabList({ tabs, className = "" }: TabListProps) {
  const { active, setActive, variant, baseId } = useTabsContext();

  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    const enabled = tabs.filter((t) => !t.disabled);
    const currentEnabled = enabled.findIndex((t) => t.value === tabs[currentIndex].value);

    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      const next = enabled[(currentEnabled + 1) % enabled.length];
      if (next) {
        setActive(next.value);
        document.getElementById(`${baseId}-tab-${next.value}`)?.focus();
      }
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      const prev = enabled[(currentEnabled - 1 + enabled.length) % enabled.length];
      if (prev) {
        setActive(prev.value);
        document.getElementById(`${baseId}-tab-${prev.value}`)?.focus();
      }
    }
  }

  return (
    <div
      role="tablist"
      className={["flex overflow-x-auto", listStyles[variant], className].filter(Boolean).join(" ")}
    >
      {tabs.map((tab, i) => {
        const isActive = active === tab.value;
        return (
          <button
            key={tab.value}
            id={`${baseId}-tab-${tab.value}`}
            role="tab"
            type="button"
            aria-selected={isActive}
            aria-controls={`${baseId}-panel-${tab.value}`}
            aria-disabled={tab.disabled}
            tabIndex={isActive ? 0 : -1}
            disabled={tab.disabled}
            onClick={() => !tab.disabled && setActive(tab.value)}
            onKeyDown={(e) => handleKeyDown(e, i)}
            className={getTabStyle(variant, isActive, Boolean(tab.disabled))}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
};

interface TabPanelProps {
  value: string;
  children: ReactNode;
  className?: string;
}

Tabs.Panel = function TabPanel({ value, children, className = "" }: TabPanelProps) {
  const { active, baseId } = useTabsContext();
  const isActive = active === value;

  return (
    <div
      id={`${baseId}-panel-${value}`}
      role="tabpanel"
      aria-labelledby={`${baseId}-tab-${value}`}
      hidden={!isActive}
      tabIndex={0}
      className={className}
    >
      {isActive ? children : null}
    </div>
  );
};

// 使用例:
// <Tabs defaultValue="overview" variant="underline">
//   <Tabs.List tabs={[
//     { value: "overview", label: "概要" },
//     { value: "activity", label: "アクティビティ" },
//     { value: "settings", label: "設定", disabled: true },
//   ]} />
//   <Tabs.Panel value="overview" className="pt-6"><Overview /></Tabs.Panel>
//   <Tabs.Panel value="activity" className="pt-6"><Activity /></Tabs.Panel>
// </Tabs>
