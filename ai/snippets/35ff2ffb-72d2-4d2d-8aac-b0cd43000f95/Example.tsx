import { AnimatedList } from "./AnimatedList";

const notices = [
  {
    id: "1",
    icon: "💬",
    title: "新しいメッセージ",
    body: "山田さん: 資料ありがとうございます",
    color: "bg-sky-100",
  },
  {
    id: "2",
    icon: "💰",
    title: "入金がありました",
    body: "サンプル株式会社 ¥120,000",
    color: "bg-emerald-100",
  },
  {
    id: "3",
    icon: "📅",
    title: "予定のリマインド",
    body: "15:00 定例ミーティング",
    color: "bg-amber-100",
  },
  {
    id: "4",
    icon: "✅",
    title: "タスク完了",
    body: "見積書の作成が完了しました",
    color: "bg-violet-100",
  },
];

export default function Demo() {
  return (
    <div className="mx-auto h-80 max-w-sm overflow-hidden p-4">
      <AnimatedList
        aria-label="最近の通知"
        loop
        interval={1500}
        items={notices.map((n) => ({
          id: n.id,
          content: (
            <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <span
                aria-hidden="true"
                className={[
                  "flex h-10 w-10 items-center justify-center rounded-xl text-lg",
                  n.color,
                ].join(" ")}
              >
                {n.icon}
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {n.title}
                </p>
                <p className="text-xs text-slate-500">{n.body}</p>
              </div>
            </div>
          ),
        }))}
      />
    </div>
  );
}
