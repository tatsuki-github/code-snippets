import { DirectionAwareHover } from "./DirectionAwareHover";

const photo = (a: string, b: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/><circle cx="300" cy="80" r="40" fill="#fff" fill-opacity=".6"/><path d="M0 300 L140 150 L240 240 L300 190 L400 300Z" fill="#000" fill-opacity=".25"/></svg>`)}`;

export default function Demo() {
  return (
    <div className="flex flex-wrap gap-6 p-6">
      <DirectionAwareHover
        imageUrl={photo("#38bdf8", "#1e3a8a")}
        imageAlt="湖と山の風景"
      >
        <p className="text-lg font-bold">湖畔のコテージ</p>
        <p className="text-sm text-slate-200">1 泊 12,000 円〜</p>
      </DirectionAwareHover>
      <DirectionAwareHover
        imageUrl={photo("#fbbf24", "#be123c")}
        imageAlt="夕焼けの丘"
      >
        <p className="text-lg font-bold">夕焼けの丘</p>
        <p className="text-sm text-slate-200">日帰りツアー 4,800 円</p>
      </DirectionAwareHover>
    </div>
  );
}
