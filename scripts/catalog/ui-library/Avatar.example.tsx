import { Avatar, AvatarGroup } from "./Avatar";

export default function Demo() {
  const people = ["山田 太郎", "佐藤 花子", "Alice Brown", "Bob Lee", "田中 一郎", "鈴木 次郎"].map((name) => ({ name }));

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        <Avatar name="山田 太郎" size="xs" />
        <Avatar name="佐藤 花子" size="sm" status="online" />
        <Avatar name="Alice Brown" size="md" status="away" />
        <Avatar name="Bob Lee" size="lg" status="busy" />
        <Avatar name="画像なし" src="https://invalid.example/none.png" size="xl" />
      </div>
      <AvatarGroup people={people} max={4} />
    </div>
  );
}
