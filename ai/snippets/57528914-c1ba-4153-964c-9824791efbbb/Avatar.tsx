/**
 * Avatar / AvatarGroup — 画像・イニシャル・ステータス付きアバター
 *
 * 設計参考: shadcn/ui Avatar, Material UI Avatar(AvatarGroup), Vuetify v-avatar
 * - 画像の読み込み失敗時はイニシャルへフォールバック
 * - 名前から決定的に背景色を選ぶ
 */

import { useEffect, useState } from "react";

type Size = "xs" | "sm" | "md" | "lg" | "xl";
type Status = "online" | "away" | "busy" | "offline";

const sizeClasses: Record<Size, string> = { xs: "h-6 w-6 text-[10px]", sm: "h-8 w-8 text-xs", md: "h-10 w-10 text-sm", lg: "h-14 w-14 text-base", xl: "h-20 w-20 text-xl" };
const statusClasses: Record<Status, string> = { online: "bg-emerald-500", away: "bg-amber-400", busy: "bg-red-500", offline: "bg-slate-400" };
const palette = ["bg-blue-500", "bg-emerald-500", "bg-amber-500", "bg-rose-500", "bg-violet-500", "bg-cyan-600", "bg-orange-500", "bg-slate-600"];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return Array.from(parts[0]).slice(0, 2).join("").toUpperCase();
  return (Array.from(parts[0])[0] + Array.from(parts[parts.length - 1])[0]).toUpperCase();
}

function colorFor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return palette[h % palette.length];
}

interface AvatarProps {
  name: string;
  src?: string;
  size?: Size;
  status?: Status;
  className?: string;
}

export function Avatar({ name, src, size = "md", status, className = "" }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);

  return (
    <span className={["relative inline-flex shrink-0", className].join(" ")}>
      <span
        role="img"
        aria-label={name}
        className={["inline-flex select-none items-center justify-center overflow-hidden rounded-full font-semibold text-white", sizeClasses[size], src && !failed ? "bg-slate-200" : colorFor(name)].join(" ")}
      >
        {src && !failed ? <img src={src} alt="" onError={() => setFailed(true)} className="h-full w-full object-cover" /> : initials(name)}
      </span>
      {status && <span aria-label={status} className={["absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-white", statusClasses[status]].join(" ")} />}
    </span>
  );
}

interface AvatarGroupProps {
  people: { name: string; src?: string }[];
  max?: number;
  size?: Size;
}

export function AvatarGroup({ people, max = 4, size = "md" }: AvatarGroupProps) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;

  return (
    <div className="flex items-center -space-x-2">
      {shown.map((p) => (
        <Avatar key={p.name} {...p} size={size} className="rounded-full ring-2 ring-white" />
      ))}
      {rest > 0 && (
        <span className={["inline-flex items-center justify-center rounded-full bg-slate-200 font-semibold text-slate-600 ring-2 ring-white", sizeClasses[size]].join(" ")}>+{rest}</span>
      )}
    </div>
  );
}
