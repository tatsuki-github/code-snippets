import { Divider } from "./Divider";

export default function Demo() {
  return (
    <div className="max-w-sm space-y-4 text-sm text-slate-700">
      <p>上の内容</p>
      <Divider />
      <p>下の内容</p>
      <Divider>または</Divider>
      <div className="flex h-6 items-center gap-3">
        <span>ホーム</span>
        <Divider orientation="vertical" />
        <span>設定</span>
        <Divider orientation="vertical" />
        <span>ヘルプ</span>
      </div>
    </div>
  );
}
