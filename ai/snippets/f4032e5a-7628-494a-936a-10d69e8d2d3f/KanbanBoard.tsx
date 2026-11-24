/**
 * KanbanBoard — 列（ステータス）間でカードを動かすかんばんボード
 *
 * 設計参考: Trello / Jira のボード, dnd-kit の Sortable 例
 * - ドラッグ＆ドロップ（HTML5 DnD）で列の移動と並べ替え。カードにフォーカスして Alt+←→ で列移動、Alt+↑↓ で並べ替え
 * - 列ごとの WIP 上限（limit）。上限に達した列へは移せず、列見出しを赤で示す
 * - 並びの計算は純粋関数 moveCard（API に保存する前の楽観更新にも使える）。移動の結果は aria-live で読み上げる
 */

import { DragEvent, KeyboardEvent, ReactNode, useEffect, useId, useRef, useState } from "react";

export interface KanbanColumn {
  id: string;
  title: string;
  /** WIP 上限（この列に置けるカードの最大数） */
  limit?: number;
}

export interface KanbanCard {
  id: string;
  columnId: string;
  title: string;
}

/** カードを toColumn の toIndex 番目（列内の位置）へ動かした新しい配列。列内の順序は配列の順 */
export function moveCard<T extends KanbanCard>(cards: T[], cardId: string, toColumn: string, toIndex: number): T[] {
  const card = cards.find((c) => c.id === cardId);
  if (!card) return cards;
  const rest = cards.filter((c) => c.id !== cardId);
  const target = rest.filter((c) => c.columnId === toColumn);
  const index = Math.max(0, Math.min(toIndex, target.length));
  const moved = { ...card, columnId: toColumn };
  if (index === target.length) {
    // 列の末尾: その列の最後のカードの直後（列が空なら配列の末尾）
    const last = target[target.length - 1];
    const at = last ? rest.indexOf(last) + 1 : rest.length;
    return [...rest.slice(0, at), moved, ...rest.slice(at)];
  }
  const at = rest.indexOf(target[index]!);
  return [...rest.slice(0, at), moved, ...rest.slice(at)];
}

export function canDrop(cards: KanbanCard[], columns: KanbanColumn[], cardId: string, toColumn: string): boolean {
  const col = columns.find((c) => c.id === toColumn);
  const card = cards.find((c) => c.id === cardId);
  if (!col || !card) return false;
  if (card.columnId === toColumn || col.limit === undefined) return true;
  return cards.filter((c) => c.columnId === toColumn).length < col.limit;
}

interface KanbanBoardProps<T extends KanbanCard> {
  columns: KanbanColumn[];
  cards: T[];
  onChange: (cards: T[], moved: { cardId: string; from: string; to: string; index: number }) => void;
  renderCard?: (card: T) => ReactNode;
  className?: string;
}

export function KanbanBoard<T extends KanbanCard>({ columns, cards, onChange, renderCard, className = "" }: KanbanBoardProps<T>) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<{ column: string; index: number } | null>(null);
  const [message, setMessage] = useState("");
  const refocus = useRef<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const helpId = useId();

  useEffect(() => {
    if (!refocus.current) return;
    const id = refocus.current;
    [...(rootRef.current?.querySelectorAll<HTMLElement>("[data-card]") ?? [])].find((el) => el.dataset.card === id)?.focus();
    refocus.current = null;
  });

  const commit = (cardId: string, to: string, index: number) => {
    const card = cards.find((c) => c.id === cardId);
    if (!card) return;
    if (!canDrop(cards, columns, cardId, to)) {
      setMessage(`「${columns.find((c) => c.id === to)?.title}」は上限に達しているため移動できません`);
      return;
    }
    const next = moveCard(cards, cardId, to, index);
    const pos = next.filter((c) => c.columnId === to).findIndex((c) => c.id === cardId);
    onChange(next, { cardId, from: card.columnId, to, index: pos });
    setMessage(`「${card.title}」を「${columns.find((c) => c.id === to)?.title}」の ${pos + 1} 番目へ移動しました`);
  };

  const onCardKey = (e: KeyboardEvent, card: T) => {
    if (!e.altKey) return;
    const colIndex = columns.findIndex((c) => c.id === card.columnId);
    const inCol = cards.filter((c) => c.columnId === card.columnId);
    const pos = inCol.findIndex((c) => c.id === card.id);
    let to = card.columnId;
    let index = pos;
    if (e.key === "ArrowLeft" && colIndex > 0) [to, index] = [columns[colIndex - 1]!.id, Number.MAX_SAFE_INTEGER];
    else if (e.key === "ArrowRight" && colIndex < columns.length - 1) [to, index] = [columns[colIndex + 1]!.id, Number.MAX_SAFE_INTEGER];
    else if (e.key === "ArrowUp" && pos > 0) index = pos - 1;
    else if (e.key === "ArrowDown" && pos < inCol.length - 1) index = pos + 1;
    else return;
    e.preventDefault();
    refocus.current = card.id;
    commit(card.id, to, index);
  };

  const onDragOverCard = (e: DragEvent, column: string, index: number) => {
    if (!dragging) return;
    e.preventDefault();
    e.stopPropagation(); // 列の dragover で末尾に上書きされないように
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const after = e.clientY > rect.top + rect.height / 2;
    setOver({ column, index: index + (after ? 1 : 0) });
  };

  const drop = (e: DragEvent, column: string) => {
    e.preventDefault();
    if (dragging && over) {
      // 同じ列で自分より後ろへ動かすときは、自分が抜けた分だけ位置を詰める
      const card = cards.find((c) => c.id === dragging)!;
      const inCol = cards.filter((c) => c.columnId === column);
      const from = inCol.findIndex((c) => c.id === dragging);
      const index = card.columnId === column && from !== -1 && from < over.index ? over.index - 1 : over.index;
      commit(dragging, column, index);
    }
    setDragging(null);
    setOver(null);
  };

  return (
    <div ref={rootRef} className={`flex gap-3 overflow-x-auto pb-2 ${className}`}>
      {columns.map((col) => {
        const list = cards.filter((c) => c.columnId === col.id);
        const full = col.limit !== undefined && list.length >= col.limit;
        const blocked = dragging !== null && !canDrop(cards, columns, dragging, col.id);
        return (
          <section
            key={col.id}
            aria-label={col.title}
            onDragOver={(e) => {
              if (!dragging || blocked) return;
              e.preventDefault();
              if (over?.column !== col.id) setOver({ column: col.id, index: list.length });
            }}
            onDrop={(e) => drop(e, col.id)}
            className={`flex w-64 shrink-0 flex-col rounded-lg p-2 ${blocked ? "bg-red-50" : over?.column === col.id ? "bg-blue-50" : "bg-slate-100"}`}
          >
            <header className="mb-2 flex items-center justify-between px-1">
              <h3 className="text-sm font-semibold text-slate-800">{col.title}</h3>
              <span className={`rounded-full px-2 text-xs ${full ? "bg-red-100 text-red-700" : "bg-white text-slate-500"}`}>
                {list.length}
                {col.limit !== undefined ? ` / ${col.limit}` : ""}
              </span>
            </header>
            <ul className="flex min-h-[3rem] flex-col gap-2">
              {list.map((card, i) => (
                <li
                  key={card.id}
                  data-card={card.id}
                  tabIndex={0}
                  draggable
                  aria-roledescription="移動できるカード"
                  aria-describedby={helpId}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", card.id);
                    setDragging(card.id);
                  }}
                  onDragEnd={() => {
                    setDragging(null);
                    setOver(null);
                  }}
                  onDragOver={(e) => !blocked && onDragOverCard(e, col.id, i)}
                  onKeyDown={(e) => onCardKey(e, card)}
                  className={`cursor-grab rounded-md border bg-white p-3 text-sm text-slate-800 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${dragging === card.id ? "opacity-40" : ""} ${
                    over?.column === col.id && over.index === i && dragging !== card.id ? "border-t-4 border-t-blue-500" : "border-slate-200"
                  }`}
                >
                  {renderCard ? renderCard(card) : card.title}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <p id={helpId} hidden>
        Alt キーと矢印キーで移動できます
      </p>
      <p aria-live="polite" className="sr-only">
        {message}
      </p>
    </div>
  );
}
