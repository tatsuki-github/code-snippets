import { ContainerTextFlip, FlipWords, WordRotate } from "./WordRotate";

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-6 rounded-lg bg-white p-6 text-2xl font-bold text-slate-900">
      <p>
        <WordRotate
          className="text-indigo-600"
          words={["はやく", "やさしく", "たのしく"]}
        />{" "}
        作る
      </p>
      <p>
        いつでも{" "}
        <FlipWords
          className="text-rose-500"
          words={["軽やかに", "まっすぐに", "自由に"]}
        />{" "}
        働こう
      </p>
      <p className="flex flex-wrap items-center gap-2">
        <span>あなたの</span>
        <ContainerTextFlip words={["チーム", "プロジェクト", "毎日"]} />
        <span>を支えます</span>
      </p>
    </div>
  );
}
