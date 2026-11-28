import { AppleCardsCarousel } from "./AppleCardsCarousel";

const bg = (a: string, b: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 450"><defs><linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="300" height="450" fill="url(#g)"/></svg>`)}`;

const items = [
  {
    id: "1",
    category: "仕事術",
    title: "朝 15 分の計画で一日が変わる",
    src: bg("#1e3a8a", "#38bdf8"),
    content: (
      <p>
        その日の最重要タスクを 1
        つだけ決め、午前中に終わらせる習慣を紹介します。
      </p>
    ),
  },
  {
    id: "2",
    category: "健康",
    title: "座りっぱなしを防ぐ小さな工夫",
    src: bg("#065f46", "#6ee7b7"),
    content: <p>1 時間に 1 回立ち上がるだけで、肩こりと眠気が減ります。</p>,
  },
  {
    id: "3",
    category: "料理",
    title: "10 分でできる作り置き",
    src: bg("#9a3412", "#fdba74"),
    content: <p>週末にまとめて作れる、日持ちする副菜を 5 品紹介します。</p>,
  },
  {
    id: "4",
    category: "旅行",
    title: "平日に行きたい静かな温泉地",
    src: bg("#4c1d95", "#c4b5fd"),
    content: <p>混雑を避けて、ゆっくり過ごせる宿の選び方。</p>,
  },
  {
    id: "5",
    category: "お金",
    title: "家計簿を続けるコツ",
    src: bg("#334155", "#cbd5e1"),
    content: (
      <p>完璧を目指さず、大きな支出だけ記録することから始めましょう。</p>
    ),
  },
];

export default function Demo() {
  return (
    <div className="p-4">
      <AppleCardsCarousel items={items} aria-label="おすすめ記事" />
    </div>
  );
}
