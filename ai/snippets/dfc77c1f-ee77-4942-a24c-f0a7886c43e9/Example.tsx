import { Image } from "./Image";

const svg = (color: string, text: string) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="100%" height="100%" fill="${color}"/><text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" font-size="20" fill="#fff">${text}</text></svg>`)}`;

export default function Demo() {
  return (
    <div className="grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-3">
      <Image src={svg("#2563eb", "通常")} alt="青い背景のサンプル画像" ratio={16 / 9} />
      <Image src="/not-found.png" fallbackSrc={svg("#64748b", "代替画像")} alt="代替画像に切り替わった例" ratio={16 / 9} />
      <Image src="/not-found.png" alt="商品画像（未登録）" ratio={16 / 9} />
    </div>
  );
}
