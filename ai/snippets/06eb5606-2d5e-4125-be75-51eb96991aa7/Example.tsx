import { CandlestickChart, type Candle } from "./CandlestickChart";

// 架空の銘柄の値動き（乱数を使わず決まった値で作る）
const data: Candle[] = Array.from({ length: 20 }, (_, i) => {
  const base = 1500 + Math.round(Math.sin(i / 3) * 60 + i * 4);
  const open = base + ((i * 37) % 23) - 11;
  const close = base + ((i * 53) % 31) - 15;
  return {
    date: `11/${i + 1}`,
    open,
    close,
    high: Math.max(open, close) + ((i * 17) % 13) + 4,
    low: Math.min(open, close) - ((i * 29) % 11) - 4,
  };
});

export default function Demo() {
  return (
    <div className="max-w-2xl">
      <CandlestickChart
        title="サンプル株式会社の株価（円）"
        data={data}
        formatValue={(v) => `${v.toLocaleString("ja-JP")}`}
      />
    </div>
  );
}
