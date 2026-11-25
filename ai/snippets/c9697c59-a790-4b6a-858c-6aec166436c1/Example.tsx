import { AspectRatio } from "./AspectRatio";

export default function Demo() {
  return (
    <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
      <AspectRatio ratio="16:9" className="rounded-lg bg-slate-900">
        <div className="flex items-center justify-center text-sm text-white">動画プレーヤー（16:9）</div>
      </AspectRatio>
      <AspectRatio ratio={1} className="rounded-lg bg-emerald-100">
        <div className="flex items-center justify-center text-sm text-emerald-900">正方形（1:1）</div>
      </AspectRatio>
    </div>
  );
}
