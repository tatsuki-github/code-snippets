/**
 * ProgressBar / CircularProgress — 確定・不確定の進捗表示
 *
 * 設計参考: Material UI LinearProgress / CircularProgress, shadcn/ui Progress
 * - value を省略すると不確定（アニメーション）表示
 * - role="progressbar" と aria-valuenow を付与
 */

type Tone = "blue" | "green" | "amber" | "red";

const toneBg: Record<Tone, string> = { blue: "bg-blue-600", green: "bg-emerald-500", amber: "bg-amber-500", red: "bg-red-600" };
const toneText: Record<Tone, string> = { blue: "text-blue-600", green: "text-emerald-500", amber: "text-amber-500", red: "text-red-600" };

interface ProgressBarProps {
  value?: number;
  max?: number;
  label?: string;
  showValue?: boolean;
  tone?: Tone;
  className?: string;
}

export function ProgressBar({ value, max = 100, label, showValue, tone = "blue", className = "" }: ProgressBarProps) {
  const determinate = value !== undefined;
  const percent = determinate ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;

  return (
    <div className={className}>
      {(label || (showValue && determinate)) && (
        <div className="mb-1 flex justify-between text-sm">
          <span className="font-medium text-slate-900">{label}</span>
          {showValue && determinate && <span className="tabular-nums text-slate-500">{Math.round(percent)}%</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={determinate ? value : undefined}
        className="relative h-2 overflow-hidden rounded-full bg-slate-200"
      >
        {determinate ? (
          <div className={["h-full rounded-full transition-[width] duration-300", toneBg[tone]].join(" ")} style={{ width: `${percent}%` }} />
        ) : (
          <div className={["absolute inset-y-0 w-1/3 animate-pulse rounded-full", toneBg[tone]].join(" ")} style={{ left: "33%" }} />
        )}
      </div>
    </div>
  );
}

interface CircularProgressProps {
  value: number;
  size?: number;
  strokeWidth?: number;
  tone?: Tone;
  children?: React.ReactNode;
}

export function CircularProgress({ value, size = 64, strokeWidth = 6, tone = "blue", children }: CircularProgressProps) {
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.min(100, Math.max(0, value));

  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={clamped} className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className={["-rotate-90", toneText[tone]].join(" ")} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={strokeWidth} className="opacity-15" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped / 100)}
          className="transition-[stroke-dashoffset] duration-300"
        />
      </svg>
      <span className="absolute text-xs font-semibold tabular-nums text-slate-700">{children ?? `${Math.round(clamped)}%`}</span>
    </div>
  );
}
