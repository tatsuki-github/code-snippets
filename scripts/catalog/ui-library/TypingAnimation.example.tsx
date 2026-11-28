import { TypewriterEffect, TypingAnimation } from "./TypingAnimation";

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-6 rounded-lg bg-white p-6">
      <TypingAnimation as="h2" className="text-3xl font-bold text-slate-900">
        こんにちは、サンプル株式会社です。
      </TypingAnimation>
      <p className="text-xl text-slate-700">
        私たちがつくるのは{" "}
        <TypingAnimation
          cursorStyle="block"
          className="font-semibold text-indigo-600"
        >
          {["使いやすい画面", "速い検索", "安心できる仕組み"]}
        </TypingAnimation>
      </p>
      <TypewriterEffect
        spaced={false}
        className="text-2xl"
        words={[
          { text: "毎日を、" },
          { text: "もっと" },
          { text: "軽やかに。", className: "text-sky-500" },
        ]}
      />
    </div>
  );
}
