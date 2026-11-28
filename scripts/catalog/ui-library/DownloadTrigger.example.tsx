import { useState } from "react";
import { DownloadTrigger } from "./DownloadTrigger";

const ROWS = [
  ["日付", "担当", "金額"],
  ["2026-11-01", "山田", "12000"],
  ["2026-11-15", "佐藤", "8500"],
];

export default function Demo() {
  const [message, setMessage] = useState("");
  return (
    <div className="space-y-3 text-sm text-slate-700">
      <div className="flex flex-wrap gap-2">
        <DownloadTrigger
          data={"メモの内容です。\nこの文字列がそのまま保存されます。"}
          fileName="memo.txt"
          onDownloaded={(n) => setMessage(`${n} を保存しました`)}
        >
          テキストを保存
        </DownloadTrigger>
        <DownloadTrigger
          data={async () => {
            await new Promise((r) => setTimeout(r, 600));
            return ROWS.map((r) => r.join(",")).join("\r\n");
          }}
          fileName="売上一覧 2026/11.csv"
          mimeType="text/csv;charset=utf-8"
          bom
          pendingLabel="CSV を作成中…"
          onDownloaded={(n) =>
            setMessage(`${n} を保存しました（Excel 向けに BOM 付き）`)
          }
        >
          CSV をダウンロード
        </DownloadTrigger>
        <DownloadTrigger
          data={() =>
            new Blob(
              [
                JSON.stringify(
                  { name: "サンプル株式会社", plan: "pro" },
                  null,
                  2,
                ),
              ],
              { type: "application/json" },
            )
          }
          fileName="settings.json"
          className="bg-indigo-600 hover:bg-indigo-700"
          onDownloaded={(n) => setMessage(`${n} を保存しました`)}
        >
          設定を書き出す
        </DownloadTrigger>
      </div>
      <p role="status" className="text-xs text-slate-500">
        {message}
      </p>
    </div>
  );
}
