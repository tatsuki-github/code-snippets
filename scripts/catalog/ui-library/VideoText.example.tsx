import { VideoText } from "./VideoText";

// 外部の画像を使わず、SVG の data URI で模様を作る
const pattern = `data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='60' height='60'><rect width='60' height='60' fill='#0f766e'/><circle cx='30' cy='30' r='18' fill='#5eead4'/><circle cx='0' cy='0' r='10' fill='#fde68a'/><circle cx='60' cy='60' r='10' fill='#fde68a'/></svg>",
)}`;

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-6 rounded-lg bg-slate-950 p-6">
      <VideoText as="h2">OCEAN</VideoText>
      <VideoText image={pattern} fontSize={100}>
        夏の海
      </VideoText>
      <p className="text-sm text-slate-400">
        src に動画の URL を渡すと、文字の形に動画が流れます
      </p>
    </div>
  );
}
