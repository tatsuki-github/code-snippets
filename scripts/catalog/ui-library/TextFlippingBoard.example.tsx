import { TextFlippingBoard } from "./TextFlippingBoard";

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-4 rounded-lg bg-slate-100 p-6">
      <TextFlippingBoard
        aria-label="発車案内"
        columns={12}
        messages={[
          "10:24 TOKYO\nTRACK 3",
          "10:31 OSAKA\nTRACK 5",
          "10:40 博多\n3 番線",
        ]}
      />
      <p className="text-sm text-slate-500">
        4 秒ごとに行き先がパタパタと切り替わります
      </p>
    </div>
  );
}
