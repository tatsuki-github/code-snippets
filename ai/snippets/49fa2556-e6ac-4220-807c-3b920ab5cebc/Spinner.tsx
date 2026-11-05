/**
 * Spinner — 読み込み中を示すスピナー（サイズ・色・ラベル対応）
 *
 * 設計参考: Material UI CircularProgress(indeterminate), shadcn/ui Spinner
 * - role="status" と sr-only のラベルでスクリーンリーダーに通知
 */

type Size = "xs" | "sm" | "md" | "lg";

interface SpinnerProps {
  size?: Size;
  label?: string;
  className?: string;
}

const sizes: Record<Size, string> = { xs: "h-3 w-3", sm: "h-4 w-4", md: "h-6 w-6", lg: "h-10 w-10" };

export function Spinner({ size = "md", label = "読み込み中", className = "text-blue-600" }: SpinnerProps) {
  return (
    <span role="status" className="inline-flex items-center">
      <svg className={["animate-spin", sizes[size], className].join(" ")} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle className="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-90" d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  );
}
