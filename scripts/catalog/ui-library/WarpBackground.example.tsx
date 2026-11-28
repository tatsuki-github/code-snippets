import { WarpBackground } from "./WarpBackground";

export default function Demo() {
  return (
    <WarpBackground className="max-w-xl bg-white">
      <div className="w-72 rounded-xl border border-slate-200 bg-white/90 p-5 shadow-lg backdrop-blur">
        <h3 className="text-lg font-bold text-slate-900">年末キャンペーン</h3>
        <p className="mt-1 text-sm text-slate-600">
          サンプル株式会社の全プランが 12 月末まで 20% オフになります。
        </p>
      </div>
    </WarpBackground>
  );
}
