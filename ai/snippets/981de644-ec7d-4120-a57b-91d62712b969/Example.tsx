import { useWindowSize } from "./useWindowSize";

export default function Demo() {
  const { width, height, breakpoint, isMobile } = useWindowSize();

  return (
    <dl className="grid max-w-xs grid-cols-2 gap-1 text-sm text-slate-700">
      <dt>サイズ</dt>
      <dd className="tabular-nums">{width} × {height}</dd>
      <dt>ブレークポイント</dt>
      <dd>{breakpoint}</dd>
      <dt>モバイル</dt>
      <dd>{isMobile ? "はい" : "いいえ"}</dd>
    </dl>
  );
}
