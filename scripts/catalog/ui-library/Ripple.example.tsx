import { Ripple } from "./Ripple";

export default function Demo() {
  return (
    <Ripple
      className="h-72 max-w-2xl rounded-xl border border-slate-200 bg-white"
      count={7}
      baseSize={160}
      step={60}
    >
      <div className="flex h-72 flex-col items-center justify-center gap-1">
        <p className="text-2xl font-bold text-slate-900">接続を待っています…</p>
        <p className="text-sm text-slate-500">
          端末の電源が入っているか確認してください
        </p>
      </div>
    </Ripple>
  );
}
