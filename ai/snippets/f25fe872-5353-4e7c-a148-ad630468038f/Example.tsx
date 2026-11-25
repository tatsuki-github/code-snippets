import { useState } from "react";
import { Affix } from "./Affix";

export default function Demo() {
  const [stuck, setStuck] = useState(false);
  return (
    <div className="max-w-xl space-y-4">
      <p className="h-40 text-sm text-slate-600">下へスクロールすると操作バーが画面上部に貼り付きます。</p>
      <Affix offsetTop={8} onChange={setStuck}>
        <div className={["flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm", stuck ? "shadow-lg" : ""].join(" ")}>
          <span>12 件を表示中</span>
          <button className="rounded-md bg-blue-600 px-3 py-1 text-white">CSV 出力</button>
        </div>
      </Affix>
      <div className="h-[150vh] rounded-lg bg-slate-50 p-4 text-sm text-slate-500">一覧の本文</div>
    </div>
  );
}
