import { ProgressiveBlur } from "./ProgressiveBlur";

const news = Array.from({ length: 16 }, (_, i) => ({
  id: i + 1,
  title: `お知らせ ${i + 1}：サンプル株式会社の新機能を公開しました`,
  date: `2026/11/${String(28 - i).padStart(2, "0")}`,
}));

export default function Demo() {
  return (
    <div className="max-w-md rounded-xl border border-slate-200 bg-white">
      <ProgressiveBlur height="280px" aria-label="お知らせ一覧">
        <ul className="divide-y divide-slate-100 px-4">
          {news.map((n) => (
            <li key={n.id} className="py-3">
              <p className="text-sm font-medium text-slate-800">{n.title}</p>
              <p className="text-xs text-slate-500">{n.date}</p>
            </li>
          ))}
        </ul>
      </ProgressiveBlur>
    </div>
  );
}
