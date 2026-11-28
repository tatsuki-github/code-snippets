/**
 * ImagesBadge — ホバー（またはフォーカス）すると、バッジの上に画像が扇状に飛び出すバッジ
 *
 * 設計参考: Aceternity UI Images Badge
 * - バッジは href があればリンク、無ければ本物の <button>。キーボードフォーカスでもホバーと同じく画像が開く
 * - 扇の並び（角度・横ずれ・高さ）は純粋関数 fanLayout で決める。画像は飾りなので aria-hidden
 * - タッチ端末ではホバーできないので、押したときの :focus で開く。prefers-reduced-motion では飛び出す動きを切ってフェードだけにする
 */

import { CSSProperties, ReactNode } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** count 枚を扇状に広げる位置。spread = 両端の角度の差（度） */
export function fanLayout(count: number, spread = 40, gap = 28, lift = 46) {
  const n = Math.max(0, Math.floor(count));
  if (n === 0) return [];
  const mid = (n - 1) / 2;
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0 : (i - mid) / mid; // -1〜1
    return {
      rotate: Math.round(t * (spread / 2) * 10) / 10,
      x: Math.round((i - mid) * gap),
      y: -Math.round(lift - Math.abs(t) * 8),
    };
  });
}

export interface ImagesBadgeProps {
  children: ReactNode;
  images: string[];
  href?: string;
  onClick?: () => void;
  className?: string;
  spread?: number;
}

export function ImagesBadge({
  children,
  images,
  href,
  onClick,
  className,
  spread = 40,
}: ImagesBadgeProps) {
  const layout = fanLayout(Math.min(images.length, 5), spread);
  const cls = cx(
    "group relative inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-sm font-medium text-slate-800 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2",
    className,
  );
  const fan = (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute bottom-full left-1/2 h-0 w-0"
    >
      {layout.map((p, i) => (
        <img
          key={`${images[i]}-${i}`}
          src={images[i]}
          alt=""
          draggable={false}
          data-badge-img=""
          className="absolute bottom-0 left-0 h-14 w-11 max-w-none rounded-md border-2 border-white object-cover opacity-0 shadow-md transition-all duration-300 ease-out group-hover:opacity-100 group-focus:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-opacity"
          style={
            {
              "--fan": `translate(${p.x - 22}px, ${p.y}px) rotate(${p.rotate}deg)`,
              transform: "translate(-22px, 20px) scale(.4)",
              transitionDelay: `${i * 30}ms`,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
  const css = `[data-ibadge]:hover>span>[data-badge-img],[data-ibadge]:focus>span>[data-badge-img]{transform:var(--fan)!important}@media (prefers-reduced-motion: reduce){[data-ibadge]>span>[data-badge-img]{transform:var(--fan)!important}}`;
  return (
    <>
      <style>{css}</style>
      {href ? (
        <a href={href} data-ibadge="" className={cls}>
          {fan}
          {children}
        </a>
      ) : (
        <button type="button" data-ibadge="" onClick={onClick} className={cls}>
          {fan}
          {children}
        </button>
      )}
    </>
  );
}
