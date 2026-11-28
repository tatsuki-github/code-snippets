import { useRef } from "react";
import { ScrollTimeline } from "./ScrollTimeline";

const Box = ({ children }: { children: string }) => (
  <div className="h-24 rounded-xl bg-gradient-to-br from-slate-100 to-sky-100 p-4 text-sm text-slate-600 shadow-sm">
    {children}
  </div>
);

const items = [
  {
    title: "2026",
    content: (
      <div className="space-y-3">
        <p className="text-sm text-slate-700">
          海外拠点を開設し、英語版の提供を始めました。
        </p>
        <Box>シンガポールオフィス</Box>
      </div>
    ),
  },
  {
    title: "2024",
    content: (
      <div className="space-y-3">
        <p className="text-sm text-slate-700">
          利用企業が 1,000 社を超えました。
        </p>
        <Box>記念イベントの様子</Box>
      </div>
    ),
  },
  {
    title: "2022",
    content: (
      <div className="space-y-3">
        <p className="text-sm text-slate-700">
          サンプル株式会社を設立。最初の製品を公開しました。
        </p>
        <Box>創業メンバー</Box>
      </div>
    ),
  },
];

export default function Demo() {
  const box = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={box}
      className="h-[28rem] overflow-y-auto rounded-xl border border-slate-200"
    >
      <ScrollTimeline
        scrollContainer={box}
        heading="沿革"
        description="これまでの歩みをご紹介します。"
        items={items}
      />
    </div>
  );
}
