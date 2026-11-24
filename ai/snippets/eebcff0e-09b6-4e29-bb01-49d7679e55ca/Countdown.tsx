/**
 * Countdown — 締め切り・セール終了・受付開始までの残り時間
 *
 * 設計参考: キャンペーン LP のカウントダウン, 予約受付の残り時間表示
 * - 残り時間は毎回「目標時刻 − 現在時刻」で計算する（setInterval の遅れが積み重ならない）。秒の境目に合わせて更新
 * - serverOffsetMs で端末の時計のずれを補正できる（サーバー時刻 − 端末時刻）
 * - 0 になったら onComplete を 1 回だけ呼ぶ。読み上げは 1 秒ごとにはせず、分が変わったときだけ aria-live で伝える
 * - SSR では残り時間を出さず（端末の時刻と一致しないため）、マウント後に表示する
 */

import { ReactNode, useEffect, useRef, useState } from "react";

export interface Remaining {
  total: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function remaining(target: number, now: number): Remaining {
  const total = Math.max(0, target - now);
  const s = Math.floor(total / 1000);
  return { total, days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}

interface CountdownProps {
  /** 目標時刻（Date・ミリ秒・ISO 文字列） */
  target: Date | number | string;
  onComplete?: () => void;
  serverOffsetMs?: number;
  label?: string;
  completedText?: ReactNode;
  className?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function Countdown({ target, onComplete, serverOffsetMs = 0, label = "残り時間", completedText = "受付を終了しました", className = "" }: CountdownProps) {
  const targetMs = target instanceof Date ? target.getTime() : typeof target === "string" ? Date.parse(target) : target;
  const [now, setNow] = useState<number | null>(null);
  const done = useRef(false);
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;

  useEffect(() => {
    done.current = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const t = Date.now() + serverOffsetMs;
      setNow(t);
      if (t >= targetMs) {
        if (!done.current) {
          done.current = true;
          completeRef.current?.();
        }
        return;
      }
      timer = setTimeout(tick, 1000 - (t % 1000) + 5); // 次の秒の境目の直後
    };
    tick();
    return () => clearTimeout(timer);
  }, [targetMs, serverOffsetMs]);

  if (Number.isNaN(targetMs)) return null;
  if (now === null) return <span className={className} aria-hidden>--:--:--</span>;
  const r = remaining(targetMs, now);
  if (r.total === 0)
    return (
      <p role="status" className={`text-sm font-medium text-slate-600 ${className}`}>
        {completedText}
      </p>
    );

  const units: [string, number][] = [["日", r.days], ["時間", r.hours], ["分", r.minutes], ["秒", r.seconds]];
  const spoken = `${label} ${r.days ? `${r.days}日` : ""}${r.hours}時間${r.minutes}分`;
  return (
    <div className={className}>
      <span className="sr-only" aria-live="polite">
        {spoken}
      </span>
      <div aria-hidden className="flex items-end gap-2">
        {units
          .filter(([u, v]) => u !== "日" || v > 0)
          .map(([u, v]) => (
            <div key={u} className="flex flex-col items-center">
              <span className="min-w-[2.5rem] rounded-md bg-slate-900 px-2 py-1 text-center text-2xl font-bold tabular-nums text-white">{u === "日" ? v : pad(v)}</span>
              <span className="mt-1 text-xs text-slate-500">{u}</span>
            </div>
          ))}
      </div>
    </div>
  );
}
