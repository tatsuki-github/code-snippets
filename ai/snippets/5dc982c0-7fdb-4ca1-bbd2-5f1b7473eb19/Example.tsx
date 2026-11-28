import { Sparkline } from "./Sparkline";

const rows = [
  { name: "売上", value: "128 万円", data: [80, 92, 88, 101, 110, 104, 128] },
  { name: "解約数", value: "14 件", data: [22, 20, 21, 18, 17, 15, 14] },
  { name: "問い合わせ", value: "63 件", data: [60, 64, 58, null, 61, 66, 63] },
];

export default function Demo() {
  return (
    <table className="w-full max-w-md text-sm">
      <thead>
        <tr className="text-left text-xs text-slate-500">
          <th className="py-1 font-medium">指標</th>
          <th className="py-1 font-medium">直近</th>
          <th className="py-1 font-medium">7 週の推移</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.name} className="border-t border-slate-100">
            <td className="py-2 text-slate-800">{r.name}</td>
            <td className="py-2 tabular-nums text-slate-900">{r.value}</td>
            <td className="py-2">
              <Sparkline
                label={`${r.name}の推移`}
                data={r.data}
                fill={i === 0}
                trendColors={
                  r.name === "解約数"
                    ? { up: "#D55E00", down: "#009E73" }
                    : { up: "#009E73", down: "#D55E00" }
                }
              />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
