import { useState } from "react";
import { AppBar } from "./AppBar";

export default function Demo() {
  const [page, setPage] = useState("home");

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <AppBar
        brand="Acme"
        current={page}
        onNavigate={setPage}
        links={[
          { value: "home", label: "ホーム" },
          { value: "docs", label: "ドキュメント" },
          { value: "pricing", label: "料金" },
        ]}
        actions={<button className="rounded-md bg-blue-600 px-3 py-1.5 text-sm text-white hover:bg-blue-700">ログイン</button>}
      />
      <p className="p-4 text-sm text-slate-600">現在のページ: {page}</p>
    </div>
  );
}
