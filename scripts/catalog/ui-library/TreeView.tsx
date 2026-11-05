/**
 * TreeView — 展開・折りたたみ・選択ができるツリー
 *
 * 設計参考: Material UI TreeView, Vuetify v-treeview
 * - role="tree" / "treeitem"、↑↓ で移動、→ 展開 / ← 折りたたみ・親へ、Enter で選択
 * - 展開状態は内部管理（defaultExpanded で初期化）、選択は制御
 */

import { KeyboardEvent, ReactNode, useMemo, useRef, useState } from "react";

export interface TreeNode {
  id: string;
  label: ReactNode;
  children?: TreeNode[];
}

interface TreeViewProps {
  nodes: TreeNode[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  defaultExpanded?: string[];
  className?: string;
}

interface Flat {
  node: TreeNode;
  depth: number;
  parent: string | null;
}

export function TreeView({ nodes, selectedId, onSelect, defaultExpanded = [], className = "" }: TreeViewProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(defaultExpanded));
  const [focusId, setFocusId] = useState<string>(selectedId ?? nodes[0]?.id ?? "");
  const refs = useRef(new Map<string, HTMLDivElement>());

  const visible = useMemo(() => {
    const out: Flat[] = [];
    const walk = (list: TreeNode[], depth: number, parent: string | null) => {
      for (const node of list) {
        out.push({ node, depth, parent });
        if (node.children?.length && expanded.has(node.id)) walk(node.children, depth + 1, node.id);
      }
    };
    walk(nodes, 0, null);
    return out;
  }, [nodes, expanded]);

  function toggle(id: string, open?: boolean) {
    setExpanded((cur) => {
      const next = new Set(cur);
      const shouldOpen = open ?? !next.has(id);
      if (shouldOpen) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  const tabbableId = visible.some((v) => v.node.id === focusId) ? focusId : visible[0]?.node.id;

  function focusNode(id: string) {
    setFocusId(id);
    refs.current.get(id)?.focus();
  }

  function onKeyDown(e: KeyboardEvent, i: number) {
    const { node, parent } = visible[i];
    const hasChildren = Boolean(node.children?.length);
    if (e.key === "ArrowDown" && visible[i + 1]) focusNode(visible[i + 1].node.id);
    else if (e.key === "ArrowUp" && visible[i - 1]) focusNode(visible[i - 1].node.id);
    else if (e.key === "ArrowRight" && hasChildren) {
      if (!expanded.has(node.id)) toggle(node.id, true);
      else focusNode(node.children![0].id);
    } else if (e.key === "ArrowLeft") {
      if (hasChildren && expanded.has(node.id)) toggle(node.id, false);
      else if (parent) focusNode(parent);
    } else if (e.key === "Enter" || e.key === " ") onSelect(node.id);
    else if (e.key === "Home") focusNode(visible[0].node.id);
    else if (e.key === "End") focusNode(visible[visible.length - 1].node.id);
    else return;
    e.preventDefault();
  }

  return (
    <div role="tree" className={className}>
      {visible.map(({ node, depth }, i) => {
        const hasChildren = Boolean(node.children?.length);
        const isOpen = expanded.has(node.id);
        const selected = node.id === selectedId;
        return (
          <div
            key={node.id}
            ref={(el) => {
              if (el) refs.current.set(node.id, el);
              else refs.current.delete(node.id);
            }}
            role="treeitem"
            aria-expanded={hasChildren ? isOpen : undefined}
            aria-selected={selected}
            aria-level={depth + 1}
            tabIndex={node.id === tabbableId ? 0 : -1}
            onFocus={() => setFocusId(node.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            onClick={() => {
              onSelect(node.id);
              if (hasChildren) toggle(node.id);
            }}
            style={{ paddingLeft: 8 + depth * 16 }}
            className={["flex cursor-pointer select-none items-center gap-1.5 rounded py-1.5 pr-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500", selected ? "bg-blue-50 font-medium text-blue-700" : "text-slate-700 hover:bg-slate-100"].join(" ")}
          >
            <span aria-hidden="true" className={["w-4 text-center text-xs text-slate-400 transition-transform", hasChildren && isOpen ? "rotate-90" : ""].join(" ")}>
              {hasChildren ? "▸" : ""}
            </span>
            {node.label}
          </div>
        );
      })}
    </div>
  );
}
