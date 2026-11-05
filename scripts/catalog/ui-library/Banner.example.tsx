import { Banner } from "./Banner";

export default function Demo() {
  return (
    <div className="space-y-3 overflow-hidden rounded-xl border border-slate-200">
      <Banner action={{ label: "詳しく見る", onClick: () => {} }}>新機能が追加されました。</Banner>
      <Banner tone="warning">11/10 02:00〜04:00 はメンテナンスのため利用できません。</Banner>
      <Banner tone="error" dismissible={false}>サーバーに接続できません。</Banner>
    </div>
  );
}
