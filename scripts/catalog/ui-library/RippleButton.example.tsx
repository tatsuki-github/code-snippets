import { useState } from "react";
import {
  InteractiveHoverButton,
  MagneticButton,
  RippleButton,
} from "./RippleButton";

export default function Demo() {
  const [count, setCount] = useState(0);
  return (
    <div className="flex flex-wrap items-center gap-4 p-4">
      <RippleButton onClick={() => setCount((c) => c + 1)}>
        押してみる（{count} 回）
      </RippleButton>
      <InteractiveHoverButton>詳しく見る</InteractiveHoverButton>
      <MagneticButton>お問い合わせ</MagneticButton>
    </div>
  );
}
