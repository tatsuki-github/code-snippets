import { ChromaticImage } from "./ChromaticImage";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200"><rect width="320" height="200" fill="#0f172a"/><circle cx="110" cy="100" r="58" fill="#f8fafc"/><rect x="180" y="48" width="96" height="104" rx="14" fill="#fbbf24"/><text x="24" y="182" font-family="sans-serif" font-size="16" font-weight="700" fill="#e2e8f0">SAMPLE GRAPHIC</text></svg>`;
const sample = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export default function Demo() {
  return (
    <div className="max-w-xl space-y-2">
      <ChromaticImage
        src={sample}
        alt="白い円と黄色い四角のグラフィック（サンプル）"
        width={320}
        height={200}
        intensity={7}
      />
      <p className="text-xs text-slate-500">
        カーソルを重ねると RGB がずれて傾きます。
      </p>
    </div>
  );
}
