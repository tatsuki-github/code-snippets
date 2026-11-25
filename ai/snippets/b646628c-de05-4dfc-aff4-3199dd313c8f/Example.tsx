import { useFullscreen } from "./useFullscreen";

export default function Demo() {
  const { ref, fullscreen, supported, toggle, error } = useFullscreen<HTMLDivElement>();
  return (
    <div className="max-w-xl space-y-2">
      <div ref={ref} className="flex aspect-video flex-col items-center justify-center gap-3 rounded-lg bg-slate-900 text-white">
        <p className="text-sm">売上ダッシュボード</p>
        <button type="button" onClick={toggle} disabled={!supported} className="rounded-md bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20 disabled:opacity-40">
          {fullscreen ? "全画面を終了（Esc）" : "全画面で表示"}
        </button>
      </div>
      {!supported && <p className="text-xs text-slate-500">このブラウザでは全画面表示を使えません。</p>}
      {error && <p className="text-xs text-red-600">{error.message}</p>}
    </div>
  );
}
