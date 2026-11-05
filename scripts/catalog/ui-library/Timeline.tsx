/**
 * Timeline — 時系列イベントの縦タイムライン
 *
 * 設計参考: Material UI Timeline, Vuetify v-timeline
 * - 状態（done / current / upcoming）ごとにマーカー色を切り替え
 */

import { ReactNode } from "react";

type State = "done" | "current" | "upcoming";

export interface TimelineEvent {
  id: string;
  title: ReactNode;
  time?: string;
  description?: ReactNode;
  state?: State;
  icon?: ReactNode;
}

const dot: Record<State, string> = {
  done: "border-emerald-500 bg-emerald-500 text-white",
  current: "border-blue-600 bg-white text-blue-600 ring-4 ring-blue-100",
  upcoming: "border-slate-300 bg-white text-slate-400",
};

export function Timeline({ events, className = "" }: { events: TimelineEvent[]; className?: string }) {
  return (
    <ol className={className}>
      {events.map((ev, i) => {
        const state = ev.state ?? "done";
        const last = i === events.length - 1;
        return (
          <li key={ev.id} aria-current={state === "current" ? "step" : undefined} className="relative flex gap-4 pb-6 last:pb-0">
            {!last && <span aria-hidden="true" className="absolute left-3.5 top-7 h-full w-0.5 -translate-x-1/2 bg-slate-200" />}
            <span className={["z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs", dot[state]].join(" ")}>{ev.icon ?? (state === "done" ? "✓" : "")}</span>
            <div className="min-w-0 pt-0.5">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <p className={["text-sm font-medium", state === "upcoming" ? "text-slate-500" : "text-slate-900"].join(" ")}>{ev.title}</p>
                {ev.time && <time className="text-xs text-slate-400">{ev.time}</time>}
              </div>
              {ev.description && <p className="mt-0.5 text-sm text-slate-600">{ev.description}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
