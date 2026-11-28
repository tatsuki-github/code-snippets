import { MatrixChart } from "./MatrixChart";

const days = ["月", "火", "水", "木", "金", "土", "日"];
const slots = ["9時", "12時", "15時", "18時", "21時"];
// 決まった式で作った架空の問い合わせ件数
const values = days.map((_, d) =>
  slots.map((_, s) =>
    d === 6 && s === 0
      ? null
      : Math.round(
          10 +
            25 * Math.abs(Math.sin((d + 1) * (s + 2) * 0.7)) +
            (d >= 5 ? 8 : 0),
        ),
  ),
);

export default function Demo() {
  return (
    <MatrixChart
      title="曜日 × 時間帯の問い合わせ件数"
      rows={days}
      cols={slots}
      values={values}
      showValues
      formatValue={(v) => `${v}`}
      colors={["#f0f9ff", "#56B4E9", "#0b3c6b"]}
    />
  );
}
