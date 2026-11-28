import { HeroVideoDialog } from "./HeroVideoDialog";

// 外部の動画は使わず、埋め込み用のサンプルページを data URI で用意する
const sample =
  "data:text/html;charset=utf-8," +
  encodeURIComponent(
    '<body style="margin:0;display:grid;place-items:center;height:100vh;background:linear-gradient(135deg,#0ea5e9,#6366f1);color:#fff;font:600 24px sans-serif">サンプル動画（ここに埋め込み動画が入ります）</body>',
  );

export default function Demo() {
  return (
    <div className="mx-auto max-w-2xl p-4">
      <HeroVideoDialog
        title="3 分でわかる製品紹介"
        src={sample}
        thumbnail={
          <span className="flex h-full w-full items-end bg-gradient-to-br from-slate-800 via-indigo-900 to-sky-800 p-6">
            <span className="text-lg font-bold text-white">
              3 分でわかる製品紹介
            </span>
          </span>
        }
      />
    </div>
  );
}
