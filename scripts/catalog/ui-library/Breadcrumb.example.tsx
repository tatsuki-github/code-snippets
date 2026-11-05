import { Breadcrumb } from "./Breadcrumb";

export default function Demo() {
  return (
    <div className="space-y-4">
      <Breadcrumb items={[{ label: "ホーム", href: "#" }, { label: "設定", href: "#" }, { label: "プロフィール" }]} />
      <Breadcrumb
        maxItems={4}
        separator="›"
        items={[
          { label: "ホーム", href: "#" },
          { label: "プロジェクト", href: "#" },
          { label: "2026", href: "#" },
          { label: "10月", href: "#" },
          { label: "レポート", href: "#" },
          { label: "詳細" },
        ]}
      />
    </div>
  );
}
