import { useElementSize } from "./useElementSize";

export default function Demo() {
  const { ref, width, height } = useElementSize<HTMLDivElement>();
  const layout = width >= 480 ? "横並び" : "縦並び";
  return (
    <div ref={ref} className="resize-x overflow-auto rounded-lg border border-slate-300 p-4" style={{ maxWidth: "100%", width: 520 }}>
      <p className="text-sm text-slate-600">
        枠の右下をドラッグして幅を変えてください。幅 {width}px × 高さ {height}px → {layout}
      </p>
      <div className={["mt-3 flex gap-2", width >= 480 ? "flex-row" : "flex-col"].join(" ")}>
        <div className="flex-1 rounded bg-slate-100 p-3 text-sm">商品画像</div>
        <div className="flex-1 rounded bg-slate-100 p-3 text-sm">商品説明</div>
      </div>
    </div>
  );
}
