import { useState } from "react";
import {
  ImageList,
  type ImageListItem,
  type ImageListVariant,
} from "./ImageList";

// 外部画像の代わりに、色違いの風景風 SVG を data URI で作る
const scene = (sky: string, ground: string, sun: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice"><rect width="160" height="120" fill="${sky}"/><circle cx="118" cy="36" r="16" fill="${sun}"/><path d="M0 96l40-40 30 28 26-22 64 44v14H0z" fill="${ground}"/></svg>`,
  )}`;

const items: ImageListItem[] = [
  {
    src: scene("#bae6fd", "#166534", "#fde047"),
    alt: "晴れた山",
    title: "朝の山並み",
    subtitle: "撮影: 山田",
    cols: 2,
    rows: 2,
    height: 220,
  },
  {
    src: scene("#fecaca", "#7c2d12", "#fb923c"),
    alt: "夕焼けの丘",
    title: "夕焼け",
    subtitle: "撮影: 佐藤",
    height: 140,
  },
  {
    src: scene("#ddd6fe", "#4c1d95", "#f5f3ff"),
    alt: "夜の山",
    title: "月夜",
    subtitle: "撮影: 鈴木",
    height: 180,
  },
  {
    src: scene("#bbf7d0", "#14532d", "#facc15"),
    alt: "草原",
    title: "草原",
    subtitle: "撮影: 山田",
    cols: 2,
    height: 120,
  },
  {
    src: scene("#e2e8f0", "#334155", "#f8fafc"),
    alt: "曇りの峰",
    title: "曇り空",
    subtitle: "撮影: 高橋",
    height: 200,
  },
  {
    src: scene("#fef3c7", "#92400e", "#f97316"),
    alt: "砂丘",
    title: "砂丘",
    subtitle: "撮影: 佐藤",
    rows: 2,
    height: 160,
  },
  {
    src: scene("#cffafe", "#155e75", "#fef08a"),
    alt: "湖畔",
    title: "湖畔",
    subtitle: "撮影: 鈴木",
    height: 130,
  },
  {
    src: scene("#fce7f3", "#831843", "#fda4af"),
    alt: "春の丘",
    title: "春",
    subtitle: "撮影: 高橋",
    height: 170,
  },
];

const variants: { value: ImageListVariant; label: string }[] = [
  { value: "standard", label: "標準" },
  { value: "quilted", label: "キルト" },
  { value: "woven", label: "織り目" },
  { value: "masonry", label: "メイソンリー" },
];

export default function Demo() {
  const [variant, setVariant] = useState<ImageListVariant>("quilted");

  return (
    <div className="max-w-xl space-y-3">
      <div className="flex gap-2 text-xs">
        {variants.map((v) => (
          <button
            key={v.value}
            type="button"
            aria-pressed={variant === v.value}
            onClick={() => setVariant(v.value)}
            className={[
              "rounded border px-2 py-1",
              variant === v.value
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-300 bg-white",
            ].join(" ")}
          >
            {v.label}
          </button>
        ))}
      </div>
      <ImageList
        aria-label="写真"
        items={items}
        variant={variant}
        cols={variant === "quilted" ? 4 : 3}
        rowHeight={variant === "quilted" ? 90 : 130}
        titleBar={variant === "standard" ? "below" : "bottom"}
      />
    </div>
  );
}
