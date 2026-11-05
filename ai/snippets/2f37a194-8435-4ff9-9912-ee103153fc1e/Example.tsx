import { ToastProvider, useToast } from "./Toast";

function Buttons() {
  const toast = useToast();
  const btn = "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50";

  return (
    <div className="flex flex-wrap gap-2">
      <button className={btn} onClick={() => toast.show({ title: "保存しました", tone: "success" })}>
        成功
      </button>
      <button className={btn} onClick={() => toast.show({ title: "通信に失敗しました", description: "時間をおいて再試行してください", tone: "error", duration: 6000 })}>
        エラー
      </button>
      <button
        className={btn}
        onClick={() =>
          toast.show({
            title: "項目を削除しました",
            tone: "info",
            action: { label: "元に戻す", onClick: () => toast.show({ title: "元に戻しました", tone: "success" }) },
          })
        }
      >
        アクション付き
      </button>
    </div>
  );
}

export default function Demo() {
  return (
    <ToastProvider>
      <Buttons />
    </ToastProvider>
  );
}
