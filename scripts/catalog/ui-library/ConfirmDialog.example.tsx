import { useState } from "react";
import { ConfirmProvider, useConfirm } from "./ConfirmDialog";

function Actions() {
  const confirm = useConfirm();
  const [log, setLog] = useState("まだ操作していません");

  async function remove() {
    const ok = await confirm({ title: "プロジェクトを削除しますか？", description: "この操作は元に戻せません。", confirmLabel: "削除する", danger: true });
    setLog(ok ? "削除しました" : "キャンセルしました");
  }

  return (
    <div className="space-y-3">
      <button className="rounded-md bg-red-600 px-3 py-1.5 text-sm text-white hover:bg-red-700" onClick={remove}>
        削除
      </button>
      <p className="text-sm text-slate-500">結果: {log}</p>
    </div>
  );
}

export default function Demo() {
  return (
    <ConfirmProvider>
      <Actions />
    </ConfirmProvider>
  );
}
