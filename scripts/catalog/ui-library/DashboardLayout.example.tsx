import { DashboardLayout } from "./DashboardLayout";

export default function Example() {
  return (
    <DashboardLayout
      title="管理画面"
      nav={[{ label: "ダッシュボード", href: "#/", active: true }, { label: "顧客", href: "#/customers" }, { label: "設定", href: "#/settings" }]}
      actions={<button type="button" className="rounded border border-slate-300 px-3 py-1 text-sm">ログアウト</button>}
    >
      <h1 className="text-xl font-bold">ダッシュボード</h1>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {["売上", "新規顧客", "解約率"].map((l) => <div key={l} className="rounded-lg border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">{l}</p><p className="text-2xl font-bold">—</p></div>)}
      </div>
    </DashboardLayout>
  );
}
