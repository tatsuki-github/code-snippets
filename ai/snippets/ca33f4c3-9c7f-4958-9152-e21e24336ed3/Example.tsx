import { LinkPreview } from "./LinkPreview";

const thumb = (from: string, to: string, label: string) =>
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="382" height="200"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="382" height="200" fill="url(#g)"/><text x="24" y="170" font-family="sans-serif" font-size="28" font-weight="700" fill="#fff">${label}</text></svg>`,
  );

export default function Demo() {
  return (
    <p className="max-w-lg p-12 text-sm leading-loose text-slate-700">
      詳しい使い方は{" "}
      <LinkPreview
        href="https://example.com/docs"
        preview={{
          title: "ドキュメント | Sample",
          description: "インストールから応用まで、手順をまとめたガイドです。",
          image: thumb("#0ea5e9", "#6366f1", "Docs"),
        }}
      >
        ドキュメント
      </LinkPreview>{" "}
      を、更新内容は{" "}
      <LinkPreview
        href="https://example.org/blog/release"
        placement="bottom"
        preview={{
          title: "リリースノート 2.0",
          description: "新しい検索と高速化について。",
          image: thumb("#f59e0b", "#ef4444", "Blog"),
        }}
      >
        ブログ
      </LinkPreview>{" "}
      をご覧ください。
    </p>
  );
}
