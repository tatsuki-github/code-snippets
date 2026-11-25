/**
 * ReadMore — 長い文章を指定の高さ・行数で切り、「続きを読む」で展開する（レビュー・商品説明・お知らせ本文）
 *
 * 設計参考: Mantine Spoiler, Ant Design Typography(ellipsis expandable)
 * - 実際に溢れているときだけボタンを出す（短い文には出さない）。中身や幅が変わったら測り直す
 * - 行数指定（lines）は line-clamp、高さ指定（maxHeight）は下端をフェードして切る
 * - 折りたたんだ部分も DOM には残す（検索エンジン・ページ内検索・読み上げで読める）
 * - ボタンは aria-expanded と aria-controls で本文と結び付ける。閉じたときは本文の先頭が見えるようにスクロール
 */

import { ReactNode, useEffect, useId, useRef, useState } from "react";

interface ReadMoreProps {
  children: ReactNode;
  /** 折りたたみ時の行数（maxHeight と同時指定時は lines を優先） */
  lines?: number;
  /** 折りたたみ時の高さ（px） */
  maxHeight?: number;
  moreLabel?: string;
  lessLabel?: string;
  className?: string;
}

export function ReadMore({ children, lines, maxHeight = 120, moreLabel = "続きを読む", lessLabel = "閉じる", className = "" }: ReadMoreProps) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      if (expanded) return;
      setOverflowing(el.scrollHeight - el.clientHeight > 1);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [expanded, children, lines, maxHeight]);

  const clampStyle = lines ? { display: "-webkit-box", WebkitBoxOrient: "vertical" as const, WebkitLineClamp: lines, overflow: "hidden" } : { maxHeight, overflow: "hidden" };
  const fade = !lines && overflowing && !expanded;

  return (
    <div className={className}>
      <div className="relative">
        <div
          ref={ref}
          id={id}
          style={expanded ? undefined : clampStyle}
          className={fade ? "[mask-image:linear-gradient(to_bottom,black_60%,transparent)]" : ""}
        >
          {children}
        </div>
      </div>
      {(overflowing || expanded) && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => {
            const next = !expanded;
            setExpanded(next);
            if (!next) {
              const top = ref.current?.getBoundingClientRect().top ?? 0;
              if (top < 0) ref.current?.scrollIntoView?.({ block: "start" });
            }
          }}
          className="mt-1 text-sm font-medium text-blue-700 hover:underline"
        >
          {expanded ? lessLabel : moreLabel}
        </button>
      )}
    </div>
  );
}
