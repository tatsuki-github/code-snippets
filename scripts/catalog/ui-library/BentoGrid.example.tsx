import { BentoCard, BentoGrid } from "./BentoGrid";

const icon = (d: string) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);

export default function Demo() {
  return (
    <div className="mx-auto max-w-5xl p-4">
      <BentoGrid>
        <BentoCard
          size="large"
          name="全文検索"
          description="資料・議事録・チャットをまとめて検索できます。"
          icon={icon("M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3")}
          href="#search"
          background={
            <div className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-gradient-to-br from-sky-200 to-indigo-300 opacity-70 blur-2xl" />
          }
        />
        <BentoCard
          name="通知"
          description="大事な更新だけを知らせます。"
          icon={icon("M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4")}
          href="#notify"
        />
        <BentoCard
          size="tall"
          name="カレンダー"
          description="チームの予定を 1 画面で。"
          icon={icon("M3 6h18v15H3zM3 10h18M8 3v4M16 3v4")}
          href="#calendar"
          background={
            <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-emerald-100 to-transparent" />
          }
        />
        <BentoCard
          size="wide"
          name="多言語対応"
          description="日本語・英語・中国語で使えます。"
          icon={icon(
            "M4 5h7M7.5 3v2M5 13c3-2 5-5 5.5-8M6 9c1 2 3 4 5 5M13 21l4-10 4 10M14.5 18h5",
          )}
          href="#i18n"
        />
        <BentoCard
          name="権限管理"
          description="部署ごとに閲覧範囲を設定。"
          icon={icon("M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z")}
        />
      </BentoGrid>
    </div>
  );
}
