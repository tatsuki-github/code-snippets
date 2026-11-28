/**
 * StatusDot — オンライン・離席中などの状態を色付きの点とラベルで示す
 *
 * 設計参考: daisyUI Status, Chakra UI Status
 * - 状態（online / away / busy / offline と success / warning / error / info）ごとに色と既定の日本語ラベルを持つ
 * - 色だけに頼らず、ラベル（hideLabel なら sr-only）でも伝える（WCAG 1.4.1）。点そのものは aria-hidden
 * - pulse で点の周りを広がる波紋を出す（prefers-reduced-motion では出さない）
 * - size（sm / md / lg）。ラベルを独自の文言に差し替えられる
 */

import { ReactNode } from "react";

export type Status =
  | "online"
  | "away"
  | "busy"
  | "offline"
  | "success"
  | "warning"
  | "error"
  | "info";

const META: Record<Status, { label: string; dot: string; ping: string }> = {
  online: {
    label: "オンライン",
    dot: "bg-emerald-500",
    ping: "bg-emerald-400",
  },
  away: { label: "離席中", dot: "bg-amber-400", ping: "bg-amber-300" },
  busy: { label: "取り込み中", dot: "bg-red-500", ping: "bg-red-400" },
  offline: { label: "オフライン", dot: "bg-slate-400", ping: "bg-slate-300" },
  success: { label: "正常", dot: "bg-emerald-500", ping: "bg-emerald-400" },
  warning: { label: "注意", dot: "bg-amber-400", ping: "bg-amber-300" },
  error: { label: "エラー", dot: "bg-red-500", ping: "bg-red-400" },
  info: { label: "情報", dot: "bg-sky-500", ping: "bg-sky-400" },
};

/** 状態ごとの既定ラベルと色 */
export const statusMeta = (status: Status) => META[status];

const SIZE = { sm: "size-1.5", md: "size-2.5", lg: "size-3.5" } as const;

export interface StatusDotProps {
  status: Status;
  label?: ReactNode;
  hideLabel?: boolean;
  pulse?: boolean;
  size?: keyof typeof SIZE;
  className?: string;
}

export function StatusDot({
  status,
  label,
  hideLabel = false,
  pulse = false,
  size = "md",
  className = "",
}: StatusDotProps) {
  const meta = statusMeta(status);
  return (
    <span
      data-status={status}
      className={`inline-flex items-center gap-1.5 text-sm text-slate-700 ${className}`}
    >
      <span aria-hidden="true" className={`relative inline-flex ${SIZE[size]}`}>
        {pulse && (
          <span
            className={`absolute inset-0 animate-ping rounded-full opacity-75 motion-reduce:hidden ${meta.ping}`}
          />
        )}
        <span
          className={`relative inline-flex rounded-full ${SIZE[size]} ${meta.dot}`}
        />
      </span>
      <span className={hideLabel ? "sr-only" : undefined}>
        {label ?? meta.label}
      </span>
    </span>
  );
}
