import { CodeDiff } from "./CodeDiff";

const before = `import { useState } from "react";

export function Counter() {
  const [count, setCount] = useState(0);
  // ここから下は変更なし
  const label = "回数";
  const unit = "回";
  const note = "押すと増えます";
  return (
    <button onClick={() => setCount(count + 1)}>
      {count}
    </button>
  );
}`;

const after = `import { useState } from "react";

export function Counter({ step = 1 }: { step?: number }) {
  const [count, setCount] = useState(0);
  // ここから下は変更なし
  const label = "回数";
  const unit = "回";
  const note = "押すと増えます";
  return (
    <button type="button" onClick={() => setCount((c) => c + step)}>
      {label}: {count}
      {unit}
    </button>
  );
}`;

export default function Demo() {
  return (
    <div className="max-w-4xl">
      <CodeDiff
        oldCode={before}
        newCode={after}
        oldTitle="Counter.tsx（変更前）"
        newTitle="Counter.tsx（変更後）"
        context={2}
      />
    </div>
  );
}
