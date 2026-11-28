/**
 * MacKeyboard — mac のキーボード配列の見た目。押したキーが沈み、物理キーの入力にも連動する
 *
 * 設計参考: Aceternity Keyboard
 * - 配列は MAC_LAYOUT（KeyboardEvent.code と表示ラベル・幅の単位）。幅は keyWidth(単位, 1 単位の px, 間隔) で計算
 * - listenToKeyboard で window の keydown / keyup を受け、押されているキーを沈ませる（入力の邪魔はしない）
 * - 画面上のキーはクリック（pointer）でも沈み onKeyPress を呼ぶ。最後に押したキーを aria-live で伝える
 * - sound を付けると Web Audio の短いクリック音（初回の操作で AudioContext を作り、破棄時に閉じる）
 * - prefers-reduced-motion では沈み込みの遷移を付けない（色の変化だけ）
 */

import { useCallback, useEffect, useRef, useState } from "react";

export interface MacKey {
  code: string;
  label: string;
  /** 上段の小さな記号 */
  sub?: string;
  /** 幅（1 = 通常のキー） */
  w?: number;
}

const letters = (s: string) =>
  s.split("").map((c) => ({ code: `Key${c}`, label: c }));

export const MAC_LAYOUT: MacKey[][] = [
  [
    { code: "Escape", label: "esc", w: 1.5 },
    ...Array.from({ length: 12 }, (_, i) => ({
      code: `F${i + 1}`,
      label: `F${i + 1}`,
    })),
    { code: "Power", label: "⏻" },
  ],
  [
    { code: "Backquote", label: "`", sub: "~" },
    ...["1!", "2@", "3#", "4$", "5%", "6^", "7&", "8*", "9(", "0)"].map(
      (s) => ({ code: `Digit${s[0]}`, label: s[0], sub: s[1] }),
    ),
    { code: "Minus", label: "-", sub: "_" },
    { code: "Equal", label: "=", sub: "+" },
    { code: "Backspace", label: "delete", w: 1.5 },
  ],
  [
    { code: "Tab", label: "tab", w: 1.5 },
    ...letters("QWERTYUIOP"),
    { code: "BracketLeft", label: "[", sub: "{" },
    { code: "BracketRight", label: "]", sub: "}" },
    { code: "Backslash", label: "\\", sub: "|" },
  ],
  [
    { code: "CapsLock", label: "caps lock", w: 1.8 },
    ...letters("ASDFGHJKL"),
    { code: "Semicolon", label: ";", sub: ":" },
    { code: "Quote", label: "'", sub: '"' },
    { code: "Enter", label: "return", w: 1.7 },
  ],
  [
    { code: "ShiftLeft", label: "shift", w: 2.3 },
    ...letters("ZXCVBNM"),
    { code: "Comma", label: ",", sub: "<" },
    { code: "Period", label: ".", sub: ">" },
    { code: "Slash", label: "/", sub: "?" },
    { code: "ShiftRight", label: "shift", w: 2.2 },
  ],
  [
    { code: "Fn", label: "fn" },
    { code: "ControlLeft", label: "control" },
    { code: "AltLeft", label: "option" },
    { code: "MetaLeft", label: "command", w: 1.3 },
    { code: "Space", label: "", w: 5.3 },
    { code: "MetaRight", label: "command", w: 1.3 },
    { code: "AltRight", label: "option" },
    { code: "ArrowLeft", label: "←" },
    { code: "ArrowUp", label: "↑" },
    { code: "ArrowDown", label: "↓" },
    { code: "ArrowRight", label: "→" },
  ],
];

/** KeyboardEvent.code から配列上のキー */
export function findMacKey(code: string): MacKey | undefined {
  for (const row of MAC_LAYOUT)
    for (const k of row) if (k.code === code) return k;
  return undefined;
}

/** w 単位のキーの幅(px)。間の隙間も含めて行がそろう */
export const keyWidth = (w: number, unit: number, gap: number) =>
  w * unit + (w - 1) * gap;

/** 読み上げ用の名前 */
const spoken = (k: MacKey) =>
  k.code === "Space" ? "スペース" : k.label || k.code;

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

interface MacKeyboardProps {
  listenToKeyboard?: boolean;
  sound?: boolean;
  onKeyPress?: (code: string) => void;
  /** 1 単位の幅(px) */
  unit?: number;
  "aria-label"?: string;
  className?: string;
}

export function MacKeyboard({
  listenToKeyboard = true,
  sound = false,
  onKeyPress,
  unit = 40,
  "aria-label": ariaLabel = "キーボード",
  className = "",
}: MacKeyboardProps) {
  const reduced = useReducedMotion();
  const [pressed, setPressed] = useState<Set<string>>(() => new Set());
  const [last, setLast] = useState<string>("");
  const audio = useRef<AudioContext | null>(null);
  const onKeyRef = useRef(onKeyPress);
  onKeyRef.current = onKeyPress;
  const gap = 6;

  const click = useCallback(() => {
    if (!sound || typeof window === "undefined") return;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return;
    try {
      audio.current ??= new Ctor();
      const ctx = audio.current;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1800, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(600, ctx.currentTime + 0.03);
      g.gain.setValueAtTime(0.12, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.04);
      osc.connect(g).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.05);
    } catch {
      /* 音が出せない環境では無視 */
    }
  }, [sound]);

  const down = useCallback(
    (code: string) => {
      setPressed((s) => (s.has(code) ? s : new Set(s).add(code)));
      const k = findMacKey(code);
      if (k) setLast(spoken(k));
      click();
      onKeyRef.current?.(code);
    },
    [click],
  );
  const up = useCallback((code: string) => {
    setPressed((s) => {
      if (!s.has(code)) return s;
      const n = new Set(s);
      n.delete(code);
      return n;
    });
  }, []);

  useEffect(() => {
    if (!listenToKeyboard) return;
    const kd = (e: KeyboardEvent) => {
      if (!e.repeat && findMacKey(e.code)) down(e.code);
    };
    const ku = (e: KeyboardEvent) => up(e.code);
    const clear = () => setPressed(new Set());
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("blur", clear);
    };
  }, [listenToKeyboard, down, up]);

  useEffect(
    () => () => {
      audio.current?.close().catch(() => undefined);
      audio.current = null;
    },
    [],
  );

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={[
        "inline-block rounded-2xl bg-slate-300 p-3 shadow-inner",
        className,
      ].join(" ")}
    >
      <div className="flex flex-col" style={{ gap }}>
        {MAC_LAYOUT.map((row, ri) => (
          <div key={ri} className="flex" style={{ gap }}>
            {row.map((k) => {
              const isDown = pressed.has(k.code);
              const fnRow = ri === 0;
              return (
                <button
                  key={k.code}
                  type="button"
                  tabIndex={-1}
                  aria-label={spoken(k)}
                  data-pressed={isDown || undefined}
                  onPointerDown={() => down(k.code)}
                  onPointerUp={() => up(k.code)}
                  onPointerLeave={() => up(k.code)}
                  className={[
                    "relative flex select-none flex-col justify-between rounded-md px-1.5 py-1 text-left font-sans leading-none text-slate-200",
                    isDown
                      ? "bg-slate-700 shadow-none"
                      : "bg-slate-900 shadow-[0_3px_0_0_#020617]",
                    k.label.length > 1 ? "text-[9px]" : "text-[11px]",
                  ].join(" ")}
                  style={{
                    width: keyWidth(k.w ?? 1, unit, gap),
                    height: fnRow ? unit * 0.6 : unit,
                    transform:
                      isDown && !reduced ? "translateY(3px)" : undefined,
                    transition: reduced
                      ? undefined
                      : "transform 50ms ease-out, background-color 80ms",
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="text-[9px] text-slate-400"
                  >
                    {k.sub ?? ""}
                  </span>
                  <span aria-hidden="true">{k.label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <p aria-live="polite" className="sr-only">
        {last && `押したキー: ${last}`}
      </p>
    </div>
  );
}
