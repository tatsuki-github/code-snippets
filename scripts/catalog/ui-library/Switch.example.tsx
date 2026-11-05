import { useState } from "react";
import { Switch } from "./Switch";

export default function Demo() {
  const [mail, setMail] = useState(true);
  const [push, setPush] = useState(false);

  return (
    <div className="space-y-4">
      <Switch checked={mail} onChange={setMail} label="メール通知" description="更新があったときにメールで知らせます" />
      <Switch checked={push} onChange={setPush} label="プッシュ通知" size="sm" />
      <Switch checked={false} onChange={() => {}} label="無効な設定" disabled />
    </div>
  );
}
