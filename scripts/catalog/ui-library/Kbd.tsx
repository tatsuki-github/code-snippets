/**
 * Kbd — キーボードショートカット表示
 *
 * 設計参考: shadcn/ui Kbd, Vuetify v-kbd
 * - keys に ["Ctrl", "K"] のように渡すと "+" でつないで表示
 */

interface KbdProps {
  keys: string[];
  className?: string;
}

export function Kbd({ keys, className = "" }: KbdProps) {
  return (
    <span className={["inline-flex items-center gap-1", className].join(" ")}>
      {keys.map((k, i) => (
        <span key={`${k}-${i}`} className="inline-flex items-center gap-1">
          {i > 0 && (
            <span aria-hidden="true" className="text-xs text-slate-400">
              +
            </span>
          )}
          <kbd className="min-w-[1.5rem] rounded border border-b-2 border-slate-300 bg-slate-50 px-1.5 py-0.5 text-center font-mono text-xs font-medium text-slate-700">{k}</kbd>
        </span>
      ))}
    </span>
  );
}
