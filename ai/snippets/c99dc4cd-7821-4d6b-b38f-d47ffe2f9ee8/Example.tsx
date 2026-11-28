import { useRef } from "react";
import { ContainerScroll, MacbookScroll } from "./ContainerScroll";

const Dashboard = () => (
  <div className="grid h-72 grid-cols-3 gap-3 bg-gradient-to-br from-slate-50 to-indigo-50 p-4">
    <div className="col-span-2 rounded-xl bg-white p-3 shadow-sm">
      <p className="text-xs font-semibold text-slate-500">今月の売上</p>
      <div className="mt-6 flex h-32 items-end gap-2">
        {[40, 65, 50, 80, 70, 95].map((h, i) => (
          <div
            key={i}
            className="flex-1 rounded-t bg-indigo-400"
            style={{ height: `${h}%` }}
          />
        ))}
      </div>
    </div>
    <div className="space-y-3">
      <div className="h-20 rounded-xl bg-white shadow-sm" />
      <div className="h-20 rounded-xl bg-white shadow-sm" />
    </div>
  </div>
);

export default function Demo() {
  const box = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={box}
      className="h-[28rem] overflow-y-auto rounded-xl border border-slate-200 bg-white"
    >
      <p className="p-6 text-center text-sm text-slate-500">
        ↓ スクロールしてください
      </p>
      <div className="h-48" />
      <ContainerScroll
        scrollContainer={box}
        title={
          <h3 className="text-3xl font-bold text-slate-900">
            すべての数字を、ひと目で
          </h3>
        }
      >
        <Dashboard />
      </ContainerScroll>
      <MacbookScroll
        scrollContainer={box}
        title={
          <h3 className="text-2xl font-bold text-slate-900">
            どこでも同じ画面で作業できます
          </h3>
        }
      >
        <div className="h-full w-full bg-gradient-to-br from-sky-400 via-indigo-500 to-fuchsia-500" />
      </MacbookScroll>
      <div className="h-96" />
    </div>
  );
}
