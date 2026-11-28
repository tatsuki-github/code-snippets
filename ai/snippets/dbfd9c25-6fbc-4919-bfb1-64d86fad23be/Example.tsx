import { TextReveal } from "./TextReveal";

export default function Demo() {
  return (
    <div className="h-80 max-w-2xl overflow-y-auto rounded-lg border border-slate-200 bg-white">
      <p className="p-6 text-sm text-slate-500">
        ↓ この枠の中をスクロールしてください
      </p>
      <TextReveal>
        私たちサンプル株式会社は、毎日の小さな不便をひとつずつ見つけて、使う人が迷わない道具に変えていきます。
      </TextReveal>
      <p className="p-6 text-sm text-slate-500">おしまい</p>
    </div>
  );
}
