import { TextAnimate, TextGenerateEffect } from "./TextAnimate";

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-6 rounded-lg bg-white p-6">
      <TextAnimate
        as="h2"
        by="character"
        animation="blur-up"
        className="text-3xl font-bold text-slate-900"
      >
        一文字ずつ現れる見出し
      </TextAnimate>
      <TextAnimate
        by="word"
        animation="slide-up"
        className="text-lg text-slate-700"
      >
        スクロールして表示範囲に入ると、言葉がひとつずつ下から現れます。
      </TextAnimate>
      <TextAnimate
        by="line"
        animation="fade"
        stagger={0.3}
        className="text-slate-600"
      >
        {"一行目：準備をする\n二行目：試してみる\n三行目：振り返る"}
      </TextAnimate>
      <TextGenerateEffect className="text-xl">
        サンプル株式会社は、小さな改善を毎日積み重ねるチームです。
      </TextGenerateEffect>
    </div>
  );
}
