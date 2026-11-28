import { useState } from "react";
import { JsonInput } from "./JsonInput";

export default function Demo() {
  const [json, setJson] = useState(
    '{"name":"サンプル株式会社","plan":"pro","seats":12,"features":["chat","search"]}',
  );
  return (
    <div className="max-w-lg">
      <JsonInput
        label="設定（JSON）"
        value={json}
        onChange={setJson}
        formatOnBlur
        rows={9}
        placeholder='{"key": "value"}'
        description="欄の外に出ると形式をチェックして整形します。「圧縮」で 1 行にまとめられます"
      />
    </div>
  );
}
