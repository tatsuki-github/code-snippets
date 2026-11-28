import { TweetCard } from "./TweetCard";

const avatar = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="#6366f1"/><text x="24" y="31" font-size="22" text-anchor="middle" fill="#fff">山</text></svg>')}`;
const photo = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><linearGradient id="g" x2="1"><stop offset="0" stop-color="#fbcfe8"/><stop offset="1" stop-color="#a5b4fc"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/></svg>')}`;

export default function Demo() {
  return (
    <div className="p-4">
      <TweetCard
        timeZone="Asia/Tokyo"
        hashtagHref={(tag) => `#tag-${encodeURIComponent(tag)}`}
        tweet={{
          author: {
            name: "山田 太郎",
            handle: "yamada_sample",
            avatar,
            verified: true,
          },
          text: "新しいダッシュボードを公開しました 🎉 詳しくは https://example.com/release/2026 をご覧ください。#リリース #サンプル @sample_team",
          createdAt: "2026-11-28T05:05:00Z",
          media: [{ src: photo, alt: "新しいダッシュボードの画面" }],
          stats: { replies: 12, reposts: 48, likes: 1024 },
        }}
      />
    </div>
  );
}
