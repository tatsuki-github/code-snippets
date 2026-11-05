import { Fab } from "./Fab";

export default function Demo() {
  return (
    <div className="flex items-center gap-4">
      <Fab icon="＋" label="追加" size="sm" />
      <Fab icon="✎" label="編集" />
      <Fab icon="＋" label="新規作成" extended />
    </div>
  );
}
