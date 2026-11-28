import { Label } from "./Label";

export default function Demo() {
  return (
    <div className="max-w-xs space-y-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="label-demo-email" required>
          メールアドレス
        </Label>
        <input
          id="label-demo-email"
          type="email"
          required
          className="rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
      </div>
      <div className="flex items-center gap-2">
        <input id="label-demo-terms" type="checkbox" className="size-4" />
        <Label htmlFor="label-demo-terms">お知らせメールを受け取る</Label>
      </div>
      <div className="flex items-center gap-2">
        <input
          id="label-demo-off"
          type="checkbox"
          disabled
          className="size-4"
        />
        <Label htmlFor="label-demo-off" disabled>
          この設定は管理者だけが変更できます
        </Label>
      </div>
    </div>
  );
}
