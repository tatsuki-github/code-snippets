import { useState } from "react";
import { SlideGroup } from "./SlideGroup";

const categories = ["すべて", "家電", "パソコン", "スマートフォン", "カメラ", "オーディオ", "ゲーム", "キッチン", "インテリア", "アウトドア", "ファッション", "食品"];

export default function Demo() {
  const [selected, setSelected] = useState("すべて");
  return (
    <div className="max-w-md">
      <SlideGroup aria-label="カテゴリ">
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={selected === c}
            onClick={() => setSelected(c)}
            className={["whitespace-nowrap rounded-full border px-3 py-1 text-sm", selected === c ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white text-slate-700"].join(" ")}
          >
            {c}
          </button>
        ))}
      </SlideGroup>
    </div>
  );
}
