import { Hero } from "./Hero";

const mock = (
  <div
    aria-hidden="true"
    className="aspect-video w-full rounded-2xl bg-gradient-to-br from-sky-200 via-indigo-200 to-fuchsia-200 shadow-xl ring-1 ring-slate-200"
  >
    <div className="m-6 h-4 w-1/3 rounded bg-white/70" />
    <div className="mx-6 grid grid-cols-3 gap-3">
      <div className="h-20 rounded-lg bg-white/60" />
      <div className="h-20 rounded-lg bg-white/60" />
      <div className="h-20 rounded-lg bg-white/60" />
    </div>
  </div>
);

export default function Demo() {
  return (
    <div className="space-y-4">
      <Hero
        eyebrow="新しくなりました"
        title="チームの情報を、ひとつの場所に"
        description="資料・議事録・タスクをまとめて検索。毎日の「どこだっけ」をなくします。"
        actions={[
          { label: "無料で始める", href: "#start" },
          { label: "資料をダウンロード", href: "#docs", variant: "secondary" },
        ]}
        media={mock}
      />
      <Hero
        variant="split"
        headingLevel={2}
        title="数分で導入できます"
        description="既存のアカウントでそのままログイン。設定はガイドに沿って進めるだけです。"
        actions={[{ label: "導入手順を見る", href: "#guide" }]}
        media={mock}
        reverse
      />
      <Hero
        variant="image"
        headingLevel={2}
        background="linear-gradient(135deg,#0ea5e9,#6366f1 55%,#a855f7)"
        title="イベント参加者を募集中"
        description="12 月のオンライン勉強会。参加は無料です。"
        actions={[{ label: "申し込む", href: "#entry" }]}
      />
    </div>
  );
}
