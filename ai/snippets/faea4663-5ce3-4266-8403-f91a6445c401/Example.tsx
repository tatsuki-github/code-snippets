import {
  AnimatedGradientText,
  AuroraText,
  ColourfulText,
  DiaTextReveal,
  ShinyText,
  StripedText,
} from "./GradientText";

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-4 rounded-lg bg-white p-6">
      <AnimatedGradientText as="h2" className="text-3xl">
        新しい働き方をはじめよう
      </AnimatedGradientText>
      <AuroraText as="p" className="text-4xl">
        オーロラのような色
      </AuroraText>
      <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-4 py-1 text-sm">
        <ShinyText>✨ 新機能を公開しました</ShinyText>
      </div>
      <p className="text-3xl">
        いつでも <ColourfulText>カラフル</ColourfulText> に
      </p>
      <DiaTextReveal as="p" className="text-3xl">
        光の帯が一度だけ走ります
      </DiaTextReveal>
      <StripedText as="p" className="text-6xl">
        縞模様 STRIPE
      </StripedText>
    </div>
  );
}
