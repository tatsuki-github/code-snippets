import { ScrollArea } from "./ScrollArea";

export default function Demo() {
  return (
    <div className="grid max-w-2xl gap-6 sm:grid-cols-2">
      <ScrollArea aria-label="更新履歴" maxHeight={200} className="rounded-lg border border-slate-200">
        <ul className="divide-y divide-slate-100 text-sm">
          {Array.from({ length: 20 }, (_, i) => (
            <li key={i} className="px-3 py-2">
              v1.{20 - i}.0 をリリースしました
            </li>
          ))}
        </ul>
      </ScrollArea>
      <ScrollArea aria-label="タグ一覧" direction="horizontal" className="rounded-lg border border-slate-200">
        <div className="flex gap-2 p-3">
          {Array.from({ length: 16 }, (_, i) => (
            <span key={i} className="whitespace-nowrap rounded-full bg-slate-100 px-3 py-1 text-xs">
              タグ {i + 1}
            </span>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
