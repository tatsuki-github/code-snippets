import { Marker, MarkerContent, MarkerIcon } from "./Marker";

export default function Demo() {
  return (
    <div className="flex max-w-lg flex-col gap-4">
      <Marker variant="separator">
        <MarkerContent>2026年11月28日（土）</MarkerContent>
      </Marker>
      <Marker role="status">
        <MarkerIcon>
          <span className="size-3 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" />
        </MarkerIcon>
        <MarkerContent shimmer>回答を作成しています…</MarkerContent>
      </Marker>
      <Marker variant="border">
        <MarkerIcon>🔍</MarkerIcon>
        <MarkerContent>社内規程を 3 件検索しました</MarkerContent>
      </Marker>
      <Marker onClick={() => undefined}>
        <MarkerContent>
          佐藤さんが会話に参加しました（詳細を見る）
        </MarkerContent>
      </Marker>
    </div>
  );
}
