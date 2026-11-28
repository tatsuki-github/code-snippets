/**
 * Terminal — mac 風のターミナル。コマンドを 1 文字ずつ打ち込み、出力行を順に表示する
 *
 * 設計参考: Magic UI Terminal, Aceternity Terminal
 * - 経過時間から「何行目の何文字目まで出すか」を純粋関数 terminalFrame で求める（タイマーの誤差がたまらない）
 * - command 行はプロンプト付きでタイプ、output 行は前の行の後にまとめて出す。loop で最後まで行ったら繰り返す
 * - 動く表示は aria-hidden にし、全文を sr-only の pre で 1 度だけ読ませる（打鍵ごとに読み上げない）
 * - prefers-reduced-motion では最初から全行を表示する。rAF は破棄時に止める
 */

import { useEffect, useMemo, useState } from "react";

export interface TerminalLine {
  text: string;
  kind?: "command" | "output";
  /** 出力行の色 */
  tone?: "default" | "success" | "error" | "muted";
}

export interface TerminalTiming {
  /** 1 文字あたりの ms */
  typingSpeed?: number;
  /** 行と行の間の ms */
  lineDelay?: number;
}

export interface TerminalFrame {
  /** 打ち終わった行の数 */
  completed: number;
  /** 打ちかけの行の文字数 */
  chars: number;
  done: boolean;
}

/** 経過時間 elapsed(ms) の時点の表示状態 */
export function terminalFrame(
  lines: TerminalLine[],
  elapsed: number,
  { typingSpeed = 45, lineDelay = 350 }: TerminalTiming = {},
): TerminalFrame {
  let t = Math.max(0, elapsed);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if ((line.kind ?? "command") === "command") {
      const dur = line.text.length * typingSpeed;
      if (t < dur)
        return {
          completed: i,
          chars: Math.floor(t / typingSpeed),
          done: false,
        };
      t -= dur;
    }
    if (t < lineDelay)
      return {
        completed: (line.kind ?? "command") === "command" ? i + 1 : i,
        chars: 0,
        done: false,
      };
    t -= lineDelay;
  }
  return { completed: lines.length, chars: 0, done: true };
}

/** 全部を表示し終えるまでの ms */
export function terminalDuration(
  lines: TerminalLine[],
  { typingSpeed = 45, lineDelay = 350 }: TerminalTiming = {},
) {
  return lines.reduce(
    (sum, l) =>
      sum +
      ((l.kind ?? "command") === "command" ? l.text.length * typingSpeed : 0) +
      lineDelay,
    0,
  );
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(!!mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

const TONE = {
  default: "text-slate-200",
  success: "text-emerald-400",
  error: "text-red-400",
  muted: "text-slate-500",
} as const;

interface TerminalProps extends TerminalTiming {
  lines: TerminalLine[];
  title?: string;
  prompt?: string;
  loop?: boolean;
  /** ループ前に止まる ms */
  loopDelay?: number;
  className?: string;
}

export function Terminal({
  lines,
  title = "zsh",
  prompt = "$",
  loop = false,
  loopDelay = 2000,
  typingSpeed = 45,
  lineDelay = 350,
  className = "",
}: TerminalProps) {
  const reduced = useReducedMotion();
  const [frame, setFrame] = useState<TerminalFrame>({
    completed: 0,
    chars: 0,
    done: false,
  });
  const timing = useMemo(
    () => ({ typingSpeed, lineDelay }),
    [typingSpeed, lineDelay],
  );

  useEffect(() => {
    if (reduced) {
      setFrame({ completed: lines.length, chars: 0, done: true });
      return;
    }
    const cycle = terminalDuration(lines, timing) + loopDelay;
    let raf = 0;
    let start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      let elapsed = now - start;
      if (loop && elapsed >= cycle) {
        start = now;
        elapsed = 0;
      }
      const f = terminalFrame(lines, elapsed, timing);
      setFrame((p) =>
        p.completed === f.completed && p.chars === f.chars && p.done === f.done
          ? p
          : f,
      );
      if (!f.done || loop) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lines, timing, loop, loopDelay, reduced]);

  const current = lines[frame.completed];
  const typing =
    !frame.done && current && (current.kind ?? "command") === "command";
  const full = lines
    .map((l) =>
      (l.kind ?? "command") === "command" ? `${prompt} ${l.text}` : l.text,
    )
    .join("\n");

  return (
    <figure
      aria-label={`${title} ターミナル`}
      className={[
        "overflow-hidden rounded-xl border border-slate-700 bg-slate-950 font-mono text-sm shadow-2xl",
        className,
      ].join(" ")}
    >
      <div className="relative flex items-center gap-1.5 border-b border-slate-800 bg-slate-900 px-4 py-2.5">
        <span
          aria-hidden="true"
          className="h-3 w-3 rounded-full bg-[#ff5f57]"
        />
        <span
          aria-hidden="true"
          className="h-3 w-3 rounded-full bg-[#febc2e]"
        />
        <span
          aria-hidden="true"
          className="h-3 w-3 rounded-full bg-[#28c840]"
        />
        <span className="absolute inset-x-0 text-center text-xs text-slate-400">
          {title}
        </span>
      </div>
      <pre className="sr-only">{full}</pre>
      <div aria-hidden="true" className="min-h-40 space-y-1 p-4">
        {lines.slice(0, frame.completed).map((l, i) =>
          (l.kind ?? "command") === "command" ? (
            <div key={i} className="text-slate-100">
              <span className="mr-2 text-emerald-400">{prompt}</span>
              {l.text}
            </div>
          ) : (
            <div
              key={i}
              className={TONE[l.tone ?? "default"]}
              style={{
                animation: reduced ? undefined : "term-in 200ms ease-out",
              }}
            >
              {l.text}
            </div>
          ),
        )}
        {typing && (
          <div className="text-slate-100">
            <span className="mr-2 text-emerald-400">{prompt}</span>
            {current.text.slice(0, frame.chars)}
            <span className="term-caret ml-0.5 inline-block h-4 w-2 translate-y-0.5 bg-slate-200" />
          </div>
        )}
        {frame.done && (
          <div className="text-slate-100">
            <span className="mr-2 text-emerald-400">{prompt}</span>
            <span className="term-caret inline-block h-4 w-2 translate-y-0.5 bg-slate-200" />
          </div>
        )}
      </div>
      <style>{`@keyframes term-in{from{opacity:0}to{opacity:1}}@keyframes term-blink{50%{opacity:0}}.term-caret{animation:term-blink 1s steps(1) infinite}@media (prefers-reduced-motion: reduce){.term-caret{animation:none}}`}</style>
    </figure>
  );
}
