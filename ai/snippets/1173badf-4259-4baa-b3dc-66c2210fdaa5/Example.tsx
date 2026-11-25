import { Tooltip } from "./Tooltip";

export default function Demo() {
  const btn = "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50";
  return (
    <div className="flex flex-wrap items-center gap-4 p-8">
      <Tooltip content="変更内容を保存します（Ctrl+S）">
        <button type="button" className={btn}>
          保存
        </button>
      </Tooltip>
      <Tooltip content="右側に表示されます" side="right">
        <button type="button" className={btn}>
          右に表示
        </button>
      </Tooltip>
      <Tooltip content="税込金額は小数点以下を切り捨てて計算します" side="bottom">
        <button type="button" aria-label="税込金額の計算方法" className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 text-xs text-slate-700">
          ?
        </button>
      </Tooltip>
    </div>
  );
}
