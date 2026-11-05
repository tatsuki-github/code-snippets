import { Popover } from "./Popover";

export default function Demo() {
  return (
    <div className="flex gap-4">
      <Popover
        trigger={(p) => (
          <button {...p} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50">
            詳細を表示
          </button>
        )}
      >
        <p className="font-semibold text-slate-900">ポップオーバー</p>
        <p className="mt-1 text-slate-600">外側クリックか Esc で閉じます。画面端では自動で位置を調整します。</p>
      </Popover>
      <Popover
        align="end"
        side="top"
        trigger={(p) => (
          <button {...p} className="rounded-md bg-blue-600 px-3 py-1.5 text-sm text-white hover:bg-blue-700">
            上に表示
          </button>
        )}
      >
        上向きに表示されます。
      </Popover>
    </div>
  );
}
