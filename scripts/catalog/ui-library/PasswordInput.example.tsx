import { useState } from "react";
import { PasswordInput } from "./PasswordInput";

export default function Demo() {
  const [pw, setPw] = useState("");

  return (
    <div className="max-w-xs">
      <PasswordInput label="新しいパスワード" value={pw} onChange={setPw} showStrength autoComplete="new-password" />
    </div>
  );
}
