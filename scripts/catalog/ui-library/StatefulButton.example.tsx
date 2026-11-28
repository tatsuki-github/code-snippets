import { useState } from "react";
import { StatefulButton } from "./StatefulButton";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function Demo() {
  const [fail, setFail] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-4 p-4">
      <StatefulButton
        onClick={async () => {
          await wait(1200);
          if (fail) throw new Error("保存できませんでした");
        }}
        successLabel="保存しました"
        errorLabel="保存に失敗"
      >
        変更を保存
      </StatefulButton>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={fail}
          onChange={(e) => setFail(e.target.checked)}
        />
        失敗させる
      </label>
    </div>
  );
}
