import { useRef } from "react";
import { BackToTop } from "./BackToTop";

export default function Demo() {
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} className="relative h-64 overflow-y-auto rounded border">
      <h2 id="top-heading" className="p-4 font-semibold">
        利用規約
      </h2>
      {Array.from({ length: 30 }, (_, i) => (
        <p key={i} className="px-4 py-2 text-sm text-slate-600">
          第 {i + 1} 条 本サービスの利用条件を定めます。
        </p>
      ))}
      {/* 枠の中で使うので fixed ではなく sticky で右下に置く */}
      <div className="sticky bottom-0 flex justify-end">
        <BackToTop target={box} threshold={120} focusTarget="top-heading" className="!static m-3" />
      </div>
    </div>
  );
}
