import { useState } from "react";
import { NotificationCenter, type NotificationItem } from "./NotificationCenter";

export default function Demo() {
  const [items, setItems] = useState<NotificationItem[]>(() => {
    const now = Date.now();
    return [
      { id: "1", title: "請求書 INV-0042 が承認されました", body: "経理部の承認が完了しました。", createdAt: now - 3 * 60_000, read: false },
      { id: "2", title: "コメントが付きました", body: "田中さん: 金額の根拠を添付してください", createdAt: now - 2 * 3600_000, read: false },
      { id: "3", title: "メンテナンスのお知らせ", createdAt: now - 26 * 3600_000, read: true },
    ];
  });
  return (
    <div className="flex justify-end">
      <NotificationCenter items={items} onRead={(ids) => setItems((xs) => xs.map((x) => (ids.includes(x.id) ? { ...x, read: true } : x)))} onOpen={() => {}} />
    </div>
  );
}
