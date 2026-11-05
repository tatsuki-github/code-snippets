import { StatCard } from "./StatCard";

export default function Demo() {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <StatCard label="売上" value="¥1,280,000" delta={12.5} trend={[3, 5, 4, 7, 6, 9, 11]} icon="¥" />
      <StatCard label="新規ユーザー" value="342" delta={-4.2} trend={[9, 8, 8, 6, 7, 5, 4]} icon="👤" />
      <StatCard label="エラー率" value="0.8%" delta={-0.3} inverse trend={[5, 4, 4, 3, 3, 2, 2]} />
    </div>
  );
}
