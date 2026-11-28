import { GeminiEffect } from "./GeminiEffect";

export default function Demo() {
  return (
    <div
      role="region"
      className="h-[420px] max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white"
      tabIndex={0}
      aria-label="スクロールして線を描く"
    >
      <GeminiEffect
        stageHeight="420px"
        scrollLength="600px"
        title="あなたの言葉が、仕事を動かす"
        description="この枠の中をスクロールすると、5 本の線が流れ込んで描かれていきます。"
      >
        <a
          href="#start"
          className="rounded-full bg-slate-900 px-5 py-2 text-sm font-semibold text-white"
        >
          はじめる
        </a>
      </GeminiEffect>
    </div>
  );
}
