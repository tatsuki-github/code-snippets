import { Carousel } from "./Carousel";

const SLIDES = [
  { title: "はじめに", color: "bg-blue-500" },
  { title: "使い方", color: "bg-emerald-500" },
  { title: "料金", color: "bg-amber-500" },
  { title: "お問い合わせ", color: "bg-rose-500" },
];

export default function Demo() {
  return (
    <Carousel className="max-w-md" label="紹介スライド">
      {SLIDES.map((s) => (
        <div key={s.title} className={["flex h-44 items-center justify-center text-xl font-bold text-white", s.color].join(" ")}>
          {s.title}
        </div>
      ))}
    </Carousel>
  );
}
