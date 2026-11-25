import { Watermark } from "./Watermark";

export default function Demo() {
  return (
    <Watermark content={["社外秘", "山田 太郎 2026/11/25"]} className="max-w-xl rounded-lg border border-slate-200">
      <div className="space-y-2 p-6 text-sm text-slate-700">
        <h3 className="text-base font-semibold text-slate-900">2026 年度 事業計画（案）</h3>
        <p>売上目標は前年比 120%。新規顧客の獲得を重点施策とする。</p>
        <p>下期に新サービスを投入し、既存顧客へのクロスセルを強化する。</p>
        <button type="button" className="rounded border border-slate-300 px-3 py-1">
          透かしの上からでも押せます
        </button>
      </div>
    </Watermark>
  );
}
