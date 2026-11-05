import { useEffect, useState } from "react";
import { CircularProgress, ProgressBar } from "./ProgressBar";

export default function Demo() {
  const [value, setValue] = useState(10);

  useEffect(() => {
    const t = setInterval(() => setValue((v) => (v >= 100 ? 0 : v + 10)), 800);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="max-w-sm space-y-5">
      <ProgressBar label="アップロード" value={value} showValue />
      <ProgressBar label="完了" value={100} tone="green" />
      <ProgressBar label="準備中（不確定）" />
      <CircularProgress value={value} tone="amber" />
    </div>
  );
}
