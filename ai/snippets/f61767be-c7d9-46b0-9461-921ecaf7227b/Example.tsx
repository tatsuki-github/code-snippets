import { ToggleTip } from "./ToggleTip";

export default function Demo() {
  return (
    <div className="max-w-md space-y-6 pt-16 text-sm text-slate-700">
      <div className="flex items-center gap-1.5">
        <label htmlFor="tt-demo-limit" className="font-medium">
          月間の上限金額
        </label>
        <ToggleTip
          label="上限金額について"
          content="上限に達すると、その月の残りの期間は自動で利用が停止されます。翌月 1 日に再開します。"
        />
      </div>
      <input
        id="tt-demo-limit"
        type="number"
        defaultValue={50000}
        className="w-40 rounded-md border border-slate-300 px-3 py-1.5"
      />
      <p className="flex items-center gap-1.5">
        請求書の発行日
        <ToggleTip
          placement="end"
          content={
            <>
              毎月末日に締めて翌月 3 営業日目に発行します。
              <a href="#tt-demo-limit" className="ml-1 underline">
                詳しく見る
              </a>
            </>
          }
        />
      </p>
      <p className="flex items-center gap-1.5">
        税区分
        <ToggleTip
          placement="bottom"
          content="軽減税率（8%）の対象品目を含む場合は「混在」を選びます。"
        />
      </p>
    </div>
  );
}
