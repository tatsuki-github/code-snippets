import { useState } from "react";
import { ErrorBoundary } from "./ErrorBoundary";

function Bomb({ explode }: { explode: boolean }) {
  if (explode) throw new Error("描画中にエラーが発生しました");
  return <p className="text-sm text-slate-700">正常に表示されています。</p>;
}

export default function Demo() {
  const [explode, setExplode] = useState(false);

  return (
    <div className="max-w-sm space-y-3">
      <button className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50" onClick={() => setExplode(true)}>
        エラーを起こす
      </button>
      <ErrorBoundary resetKeys={[explode]} fallback={({ error, reset }) => (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {error.message}
          <button className="ml-3 underline" onClick={() => { setExplode(false); reset(); }}>戻す</button>
        </div>
      )}>
        <Bomb explode={explode} />
      </ErrorBoundary>
    </div>
  );
}
