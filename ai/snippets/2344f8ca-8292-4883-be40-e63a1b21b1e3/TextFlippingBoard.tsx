/**
 * TextFlippingBoard — 駅の発車標のように、文字板がパタパタと順送りにめくれて文字が変わる表示
 *
 * 設計参考: Aceternity Text Flipping Board
 * - 文面を行 × 列の板に割り付け（normalizeBoard）、各マスは今の文字から目的の文字まで文字表（charset）を順送りにめくる（flipSequence）。表に無い文字（日本語など）は数回めくってから着地する
 * - めくりは setInterval 1 本で全マスを進め、列ごとに少しずつ遅らせる。全マスが着いたら止め、複数の文面なら interval 後に次の文面へ。破棄時に必ず解除する
 * - マスの文字が変わるたびに上半分の板が倒れる @keyframes を再生する
 * - 板は aria-hidden、今の文面を sr-only で読ませる（live を付けると切り替わりを読み上げる）
 * - prefers-reduced-motion ではめくらずに目的の文字を直接表示する
 */

import { useEffect, useRef, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

type SegmenterLike = {
  segment(input: string): Iterable<{ segment: string }>;
};

export function splitGraphemes(text: string): string[] {
  const S = (
    Intl as unknown as {
      Segmenter?: new (
        locale: string,
        options: { granularity: string },
      ) => SegmenterLike;
    }
  ).Segmenter;
  if (typeof S === "function") {
    return Array.from(
      new S("ja", { granularity: "grapheme" }).segment(text),
      (s) => s.segment,
    );
  }
  return Array.from(text);
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(Boolean(mq.matches));
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

export const BOARD_CHARSET = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:.-/!?";

/** 文面（\n で改行）を rows × columns の板に割り付ける。英字は大文字にし、足りないマスは空白 */
export function normalizeBoard(
  text: string,
  columns: number,
  rows: number,
): string[][] {
  const lines = text.split("\n");
  return Array.from({ length: rows }, (_, r) => {
    const chars = splitGraphemes((lines[r] ?? "").toUpperCase());
    return Array.from({ length: columns }, (_, c) => chars[c] ?? " ");
  });
}

/** from から to までにめくる文字の並び（最後が to）。同じ文字なら空 */
export function flipSequence(
  from: string,
  to: string,
  charset = BOARD_CHARSET,
  maxSteps = 14,
): string[] {
  if (from === to) return [];
  const list = splitGraphemes(charset);
  const n = list.length;
  if (!n) return [to];
  const start = Math.max(0, list.indexOf(from));
  const end = list.indexOf(to);
  const seq: string[] = [];
  if (end < 0) {
    for (let k = 1; k <= 3; k++) seq.push(list[(start + k) % n]);
    seq.push(to);
    return seq;
  }
  for (
    let i = (start + 1) % n, guard = 0;
    guard < n;
    i = (i + 1) % n, guard++
  ) {
    seq.push(list[i]);
    if (i === end) break;
  }
  return seq.length > maxSteps ? seq.slice(seq.length - maxSteps) : seq;
}

export interface TextFlippingBoardProps {
  /** 表示する文面（複数なら順に切り替える）。\n で改行 */
  messages: string[];
  columns?: number;
  rows?: number;
  /** 1 めくりの間隔（ミリ秒） */
  stepMs?: number;
  /** 列ごとの遅れ（めくり何回分か） */
  stagger?: number;
  /** 文面を切り替える間隔（ミリ秒） */
  interval?: number;
  charset?: string;
  /** 切り替わりを読み上げる */
  live?: boolean;
  "aria-label"?: string;
  className?: string;
}

export function TextFlippingBoard({
  messages,
  columns,
  rows,
  stepMs = 70,
  stagger = 1,
  interval = 4000,
  charset = BOARD_CHARSET,
  live = false,
  "aria-label": ariaLabel,
  className,
}: TextFlippingBoardProps) {
  const reduced = useReducedMotion();
  const cols =
    columns ??
    Math.max(
      1,
      ...messages.flatMap((m) =>
        m.split("\n").map((l) => splitGraphemes(l).length),
      ),
    );
  const rowCount =
    rows ?? Math.max(1, ...messages.map((m) => m.split("\n").length));
  const [msgIndex, setMsgIndex] = useState(0);
  const [grid, setGrid] = useState<string[][]>(() =>
    normalizeBoard("", cols, rowCount),
  );
  const gridRef = useRef(grid);
  useEffect(() => {
    gridRef.current = grid;
  }, [grid]);
  const message = messages.length ? messages[msgIndex % messages.length] : "";
  const count = messages.length;

  useEffect(() => {
    const target = normalizeBoard(message, cols, rowCount);
    let timer = 0;
    let next = 0;
    const schedule = () => {
      if (count > 1)
        next = window.setTimeout(
          () => setMsgIndex((i) => (i + 1) % count),
          interval,
        );
    };
    if (reduced) {
      setGrid(target);
      schedule();
      return () => window.clearTimeout(next);
    }
    const current = gridRef.current;
    // 途中経過はこの作業用の板に積み上げる（描画を待たずに次のめくりへ進めるため）
    const working = target.map((row, r) =>
      row.map((_, c) => current[r]?.[c] ?? " "),
    );
    const queues = target.map((row, r) =>
      row.map((ch, c) => flipSequence(working[r][c], ch, charset)),
    );
    let tick = 0;
    timer = window.setInterval(
      () => {
        tick++;
        let changed = false;
        let remaining = 0;
        queues.forEach((row, r) =>
          row.forEach((q, c) => {
            if (!q.length) return;
            if (tick > (c + r) * stagger) {
              const ch = q.shift();
              if (ch !== undefined) {
                working[r][c] = ch;
                changed = true;
              }
            }
            if (q.length) remaining++;
          }),
        );
        if (changed) setGrid(working.map((row) => row.slice()));
        if (!remaining) {
          window.clearInterval(timer);
          schedule();
        }
      },
      Math.max(16, stepMs),
    );
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(next);
    };
  }, [
    message,
    cols,
    rowCount,
    reduced,
    charset,
    stepMs,
    stagger,
    interval,
    count,
  ]);

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cx(
        "inline-block rounded-lg bg-black p-2 shadow-lg",
        className,
      )}
    >
      <style>{`@keyframes tfb-flap{from{transform:rotateX(0deg)}to{transform:rotateX(-90deg)}}@media (prefers-reduced-motion: reduce){[data-tfb-flap]{display:none}}`}</style>
      <span className="sr-only" aria-live={live ? "polite" : undefined}>
        {message.replace(/\n/g, " ")}
      </span>
      <div
        aria-hidden="true"
        className="flex flex-col gap-1 font-mono text-2xl font-bold leading-none text-amber-300"
      >
        {grid.map((row, r) => (
          <div key={r} className="flex gap-0.5">
            {row.map((ch, c) => (
              <span
                key={c}
                data-cell=""
                className="relative flex h-[1.6em] w-[1.15em] items-center justify-center overflow-hidden rounded-[3px] bg-zinc-800"
                style={{ perspective: "200px" }}
              >
                <span className="relative z-0 whitespace-pre">{ch}</span>
                <span className="absolute inset-x-0 top-1/2 z-10 h-px bg-black/70" />
                {!reduced && ch !== " " && (
                  <span
                    key={ch}
                    data-tfb-flap=""
                    className="absolute inset-x-0 top-0 z-20 h-1/2 bg-zinc-700/80"
                    style={{
                      transformOrigin: "50% 100%",
                      animationName: "tfb-flap",
                      animationDuration: `${Math.max(40, stepMs - 10)}ms`,
                      animationTimingFunction: "ease-in",
                      animationFillMode: "both",
                    }}
                  />
                )}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
