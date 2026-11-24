import { useState } from "react";
import { TransferList } from "./TransferList";

const permissions = [
  { value: "invoice.read", label: "請求書の閲覧" },
  { value: "invoice.write", label: "請求書の作成・編集" },
  { value: "invoice.approve", label: "請求書の承認" },
  { value: "user.read", label: "ユーザーの閲覧" },
  { value: "user.admin", label: "ユーザー管理（変更不可）", disabled: true },
  { value: "report.export", label: "帳票の出力" },
];

export default function Demo() {
  const [granted, setGranted] = useState(["invoice.read"]);
  return <TransferList items={permissions} value={granted} onChange={setGranted} titles={["付与できる権限", "付与済みの権限"]} />;
}
