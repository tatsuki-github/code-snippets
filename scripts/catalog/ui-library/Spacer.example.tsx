import { AbsoluteCenter, Bleed, Spacer, Wrap } from "./Spacer";

export default function Demo() {
  return (
    <div className="max-w-md space-y-6 text-sm text-slate-700">
      <div className="flex items-center rounded-lg border border-slate-200 px-3 py-2">
        <span className="font-semibold">請求書 #1024</span>
        <Spacer />
        <button
          type="button"
          className="rounded-md border border-slate-300 px-2 py-1"
        >
          印刷
        </button>
        <Spacer x={2} />
        <button
          type="button"
          className="rounded-md bg-slate-900 px-2 py-1 text-white"
        >
          送信
        </button>
      </div>
      <article className="rounded-xl border border-slate-200 p-5">
        <h3 className="font-semibold">Bleed（端まで広げる）</h3>
        <Spacer y={3} />
        <Bleed inline={5}>
          <div
            aria-hidden="true"
            className="h-24 bg-gradient-to-r from-amber-300 via-rose-300 to-indigo-300"
          />
        </Bleed>
        <Spacer y={3} />
        <p>
          画像だけカードの padding を打ち消して左右いっぱいに表示しています。
        </p>
      </article>
      <div className="relative h-28 rounded-xl bg-gradient-to-br from-slate-800 to-slate-600">
        <AbsoluteCenter className="rounded-full bg-white/90 px-4 py-1.5 font-medium text-slate-900">
          中央に重ねる
        </AbsoluteCenter>
        <AbsoluteCenter
          axis="horizontal"
          className="bottom-2 text-xs text-white/80"
        >
          横方向だけ中央
        </AbsoluteCenter>
      </div>
      <Wrap gap={2} as="ul" aria-label="タグ">
        {[
          "React",
          "TypeScript",
          "アクセシビリティ",
          "デザイン",
          "テスト",
          "パフォーマンス",
          "SSR",
        ].map((t) => (
          <li
            key={t}
            className="rounded-full bg-indigo-50 px-3 py-1 text-xs text-indigo-700"
          >
            {t}
          </li>
        ))}
      </Wrap>
    </div>
  );
}
