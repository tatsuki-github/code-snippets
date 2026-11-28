import { useWakeLock } from "./useWakeLock";

export default function Demo() {
  const lock = useWakeLock();
  if (!lock.supported) return <p className="text-sm text-slate-500">このブラウザは画面を点灯したままにする機能に対応していません。</p>;
  return (
    <div className="space-y-2 text-sm">
      <button
        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 hover:bg-slate-50"
        onClick={() => (lock.active ? lock.release() : lock.request())}
      >
        {lock.active ? "画面の点灯を解除" : "画面を点灯したままにする"}
      </button>
      <p className="text-slate-600">{lock.active ? "点灯を維持しています" : "通常の自動消灯です"}</p>
      {lock.error && <p className="text-rose-600">取得できませんでした: {lock.error.message}</p>}
    </div>
  );
}
