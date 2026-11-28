import { Footer } from "./Footer";

const svg = (d: string) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);

const socials = [
  { label: "X（旧 Twitter）", href: "#x", icon: svg("M4 4l16 16M20 4L4 20") },
  {
    label: "YouTube",
    href: "#youtube",
    icon: svg(
      "M3 7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM10 9l5 3-5 3z",
    ),
  },
  {
    label: "RSS",
    href: "#rss",
    icon: svg("M5 19h.01M5 12a7 7 0 0 1 7 7M5 5a14 14 0 0 1 14 14"),
  },
];

const columns = [
  {
    title: "製品",
    links: [
      { label: "機能", href: "#features" },
      { label: "料金", href: "#pricing" },
      { label: "更新情報", href: "#changelog" },
    ],
  },
  {
    title: "会社",
    links: [
      { label: "会社概要", href: "#about" },
      { label: "採用", href: "#jobs" },
    ],
  },
  {
    title: "サポート",
    links: [
      { label: "ヘルプ", href: "#help" },
      { label: "お問い合わせ", href: "#contact" },
      { label: "プライバシー", href: "#privacy" },
    ],
  },
];

export default function Demo() {
  return (
    <div className="space-y-6">
      <Footer
        logo={<span className="text-lg font-bold">サンプル株式会社</span>}
        description="チームの情報を 1 か所にまとめ、毎日の仕事を少し楽にするツールを作っています。"
        columns={columns}
        socials={socials}
        owner="サンプル株式会社"
        startYear={2020}
      />
      <Footer
        variant="center"
        logo={<span className="font-bold text-slate-800">Sample</span>}
        columns={[columns[0]]}
        socials={socials}
        owner="Sample Inc."
      />
    </div>
  );
}
