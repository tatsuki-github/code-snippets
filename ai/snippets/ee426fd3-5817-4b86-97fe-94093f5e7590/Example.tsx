import { useScreenRecorder } from "./useScreenRecorder";

export default function Demo() {
  const rec = useScreenRecorder({ maxDurationMs: 5 * 60_000 });
  if (!rec.supported) return <p className="text-sm text-slate-500">このブラウザは画面の録画に対応していません。</p>;
  return (
    <div className="space-y-2 text-sm">
      <div className="flex gap-2">
        <button className="rounded-md border border-slate-300 bg-white px-3 py-1.5" disabled={rec.status === "recording"} onClick={rec.start}>録画を始める</button>
        <button className="rounded-md border border-slate-300 bg-white px-3 py-1.5" disabled={rec.status !== "recording"} onClick={rec.stop}>止める</button>
        <button className="rounded-md border border-slate-300 bg-white px-3 py-1.5" disabled={rec.status !== "stopped"} onClick={rec.reset}>破棄</button>
      </div>
      {rec.status === "recording" && <p className="text-rose-600">録画中…</p>}
      {rec.error && <p className="text-slate-600">録画を始められませんでした: {rec.error.message}</p>}
      {rec.url && <video className="w-full max-w-md rounded-md" src={rec.url} controls />}
    </div>
  );
}
