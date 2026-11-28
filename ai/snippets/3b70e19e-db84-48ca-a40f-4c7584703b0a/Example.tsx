import { ExpandableCards } from "./ExpandableCards";

const art = (a: string, b: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><radialGradient id="g"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><rect width="200" height="200" fill="url(#g)"/></svg>`)}`;

const items = [
  {
    id: "a",
    title: "朝のジャズ",
    description: "サンプル楽団",
    src: art("#fde68a", "#d97706"),
    content: (
      <p>静かな朝に合うピアノトリオの演奏を集めました。全 12 曲、約 48 分。</p>
    ),
    action: (
      <a
        href="#play-a"
        className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
      >
        再生する
      </a>
    ),
  },
  {
    id: "b",
    title: "雨の日の読書",
    description: "山田 花子",
    src: art("#bae6fd", "#1e40af"),
    content: <p>雨音と一緒に聴きたい、穏やかなアコースティックの選曲です。</p>,
  },
  {
    id: "c",
    title: "夜のドライブ",
    description: "サンプル株式会社 選曲",
    src: art("#c4b5fd", "#312e81"),
    content: <p>街の灯りに合う、少しテンポの速いエレクトロニカ。</p>,
  },
];

export default function Demo() {
  return (
    <ExpandableCards items={items} aria-label="プレイリスト" className="p-4" />
  );
}
