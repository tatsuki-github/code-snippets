import { useState } from "react";
import { Rating } from "./Rating";

export default function Demo() {
  const [score, setScore] = useState(3);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Rating value={score} onChange={setScore} />
        <span className="text-sm text-slate-500">{score} / 5</span>
      </div>
      <Rating value={3.5} readOnly size={18} />
    </div>
  );
}
