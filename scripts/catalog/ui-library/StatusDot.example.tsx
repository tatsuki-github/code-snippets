import { StatusDot } from "./StatusDot";

const MEMBERS = [
  { name: "山田", status: "online" as const },
  { name: "佐藤", status: "away" as const },
  { name: "鈴木", status: "busy" as const },
  { name: "田中", status: "offline" as const },
];

export default function Demo() {
  return (
    <div className="max-w-sm space-y-5 text-sm">
      <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200">
        {MEMBERS.map((m) => (
          <li
            key={m.name}
            className="flex items-center justify-between px-3 py-2"
          >
            <span className="font-medium text-slate-800">{m.name}</span>
            <StatusDot status={m.status} pulse={m.status === "online"} />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-4">
        <StatusDot status="success" label="API 稼働中" size="lg" />
        <StatusDot status="warning" label="遅延あり" />
        <StatusDot status="error" label="障害発生" pulse />
        <StatusDot status="info" label="メンテナンス予定" size="sm" />
        <span className="inline-flex items-center gap-1">
          通知
          <StatusDot status="online" hideLabel size="sm" />
        </span>
      </div>
    </div>
  );
}
