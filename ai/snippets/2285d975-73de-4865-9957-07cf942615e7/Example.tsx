import { SplitPane } from "./SplitPane";

export default function Demo() {
  return (
    <SplitPane
      className="h-64 rounded-xl border border-slate-200"
      first={<div className="p-4 text-sm text-slate-700">左ペイン<br />境界をドラッグ、または ←→ キーで幅を変えられます。</div>}
      second={<div className="p-4 text-sm text-slate-700">右ペイン</div>}
    />
  );
}
