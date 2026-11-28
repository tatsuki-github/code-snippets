import { AnimatedTestimonials } from "./AnimatedTestimonials";

const face = (bg: string, fg: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240"><rect width="200" height="240" fill="${bg}"/><circle cx="100" cy="95" r="42" fill="${fg}"/><path d="M30 240c8-50 40-78 70-78s62 28 70 78z" fill="${fg}"/></svg>`)}`;

const testimonials = [
  {
    quote: "問い合わせへの返信が早くなり、お客様からの評価が上がりました。",
    name: "山田 太郎",
    designation: "サンプル株式会社 カスタマー部",
    src: face("#dbeafe", "#3b82f6"),
  },
  {
    quote: "初期設定が 1 日で終わり、翌週から全社で使えています。",
    name: "佐藤 花子",
    designation: "サンプル商事 総務課",
    src: face("#fce7f3", "#db2777"),
  },
  {
    quote: "料金が分かりやすく、予算の相談がしやすかったです。",
    name: "鈴木 一郎",
    designation: "サンプル工業 経理部",
    src: face("#dcfce7", "#16a34a"),
  },
];

export default function Demo() {
  return <AnimatedTestimonials testimonials={testimonials} autoplay />;
}
